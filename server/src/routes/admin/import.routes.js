import { Router } from "express";
import multer from "multer";
import { prisma } from "../../db.js";
import { requirePermission } from "../../lib/auth.js";
import { asyncHandler, unprocessable } from "../../lib/errors.js";
import { parseCsv } from "../../lib/csv.js";
import { paginationFrom, paginated } from "../../lib/pagination.js";
import { audit } from "../../lib/audit.js";
import { IMPORT_TYPES, importRows, missingHeaders, templateCsv } from "../../services/importer.js";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => {
    const ok = /\.(csv|txt)$/i.test(file.originalname) || ["text/csv", "text/plain", "application/vnd.ms-excel", "application/octet-stream"].includes(file.mimetype);
    callback(ok ? null : unprocessable("Upload a CSV file. Excel files must be saved as CSV first.", { file: "Only .csv files are accepted." }), ok);
  },
});

router.get(
  "/types",
  requirePermission("imports.run"),
  asyncHandler(async (req, res) => {
    res.json({
      items: Object.entries(IMPORT_TYPES).map(([type, definition]) => ({ type, ...definition })),
    });
  }),
);

router.get(
  "/templates/:type",
  requirePermission("imports.run"),
  asyncHandler(async (req, res) => {
    const type = String(req.params.type);
    if (!IMPORT_TYPES[type]) throw unprocessable("Unknown import type.", { type: "Choose a valid import type." });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="cais-import-${type}-template.csv"`);
    res.send(templateCsv(type));
  }),
);

router.get(
  "/history",
  requirePermission("imports.run"),
  asyncHandler(async (req, res) => {
    const { page, pageSize, skip, take } = paginationFrom(req.query, 10);
    const [total, batches] = await Promise.all([
      prisma.importBatch.count(),
      prisma.importBatch.findMany({ include: { createdBy: true }, orderBy: { createdAt: "desc" }, skip, take }),
    ]);
    res.json(
      paginated(
        batches.map((batch) => ({
          id: batch.id,
          type: batch.type,
          label: IMPORT_TYPES[batch.type]?.label ?? batch.type,
          filename: batch.filename,
          dryRun: batch.dryRun,
          totalRows: batch.totalRows,
          createdRows: batch.createdRows,
          errorRows: batch.errorRows,
          createdBy: batch.createdBy ? `${batch.createdBy.firstName ?? ""} ${batch.createdBy.lastName ?? ""}`.trim() || batch.createdBy.email : "System",
          createdAt: batch.createdAt,
        })),
        total,
        { page, pageSize },
      ),
    );
  }),
);

router.post(
  "/:type",
  requirePermission("imports.run"),
  upload.single("file"),
  asyncHandler(async (req, res) => {
    const type = String(req.params.type);
    if (!IMPORT_TYPES[type]) throw unprocessable("Unknown import type.", { type: "Choose a valid import type." });
    const dryRun = req.query.dryRun === "true" || req.body?.dryRun === "true" || req.body?.dryRun === true;
    let csvText = "";
    let filename = null;
    if (req.file) {
      csvText = req.file.buffer.toString("utf8");
      filename = req.file.originalname?.slice(0, 180) ?? "upload.csv";
    } else if (typeof req.body?.csv === "string") {
      csvText = req.body.csv;
      filename = req.body.filename ?? null;
    } else {
      throw unprocessable("Attach a CSV file to import.", { file: "No file received." });
    }
    if (csvText.length > 3 * 1024 * 1024) throw unprocessable("The CSV file is too large. Split it into files of up to 2,000 rows.", { file: "File too large." });
    const parsed = parseCsv(csvText);
    if (parsed.rows.length === 0) {
      throw unprocessable("The CSV file has no data rows. Add a header row and at least one data row.", { file: "No data rows found." });
    }
    if (parsed.rows.length > 2000) {
      throw unprocessable(`The CSV has ${parsed.rows.length} rows. Split it into files of up to 2,000 rows.`, { file: "Too many rows." });
    }
    const missing = missingHeaders(type, parsed.headers);
    if (missing.length > 0) {
      return res.status(422).json({
        message: `The CSV is missing required column(s): ${missing.join(", ")}.`,
        code: "MISSING_COLUMNS",
        fields: { file: `Missing column(s): ${missing.join(", ")}` },
        report: {
          type,
          dryRun,
          totalRows: parsed.rows.length,
          created: 0,
          invalid: parsed.rows.length,
          errors: [{ row: 1, message: `Missing required column(s): ${missing.join(", ")}. Download the template to see the expected headers.` }],
          records: [],
          accounts: [],
          warnings: [],
        },
      });
    }
    const report = await importRows({ type, rows: parsed.rows, actor: req.user, dryRun });
    if (!dryRun) {
      const stored = {
        ...report,
        accounts: report.accounts.map(({ temporaryPassword, ...account }) => account),
        records: report.records.slice(0, 300),
        errors: report.errors.slice(0, 500),
      };
      await prisma.importBatch.create({
        data: {
          type,
          filename,
          dryRun: false,
          totalRows: report.totalRows,
          createdRows: report.created,
          errorRows: report.invalid,
          report: stored,
          createdById: req.user.id,
        },
      });
      await audit(req, "IMPORT_COMPLETED", {
        entityType: "Import",
        entityId: type,
        summary: `Imported ${report.created} of ${report.totalRows} ${IMPORT_TYPES[type].label.toLowerCase()} row(s); ${report.invalid} row(s) reported errors`,
        metadata: { type, filename, created: report.created, invalid: report.invalid },
      });
    }
    res.status(dryRun ? 200 : 201).json({
      message: dryRun
        ? `Validation complete: ${report.created} row(s) ready to import, ${report.invalid} row(s) with errors.`
        : `Import complete: ${report.created} row(s) created, ${report.invalid} row(s) with errors.`,
      report,
    });
  }),
);

export default router;
