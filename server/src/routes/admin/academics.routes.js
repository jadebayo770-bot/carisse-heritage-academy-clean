import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { requirePermission } from "../../lib/auth.js";
import { asyncHandler, conflict, notFound, unprocessable } from "../../lib/errors.js";
import { validate, idParam, optionalString, requiredString, dateOnlySchema } from "../../lib/validation.js";
import { audit } from "../../lib/audit.js";
import { formatDateOnly, toDateOnly } from "../../lib/time.js";
import { DEFAULT_BANDS } from "../../lib/grading.js";
import { fullName } from "../../services/summaries.js";

const router = Router();

/* ------------------------------------------------------------ sessions */

const sessionSchema = z.object({
  name: requiredString("Session name", 4, 40),
  startDate: dateOnlySchema,
  endDate: dateOnlySchema,
  isCurrent: z.boolean().optional().default(false),
});

function validateSessionDates(body) {
  const fields = {};
  if (toDateOnly(body.endDate) <= toDateOnly(body.startDate)) fields.endDate = "End date must be after the start date.";
  if (Object.keys(fields).length) throw unprocessable("Please check the session dates.", fields);
}

router.get(
  "/sessions",
  requirePermission("academics.read"),
  asyncHandler(async (req, res) => {
    const sessions = await prisma.academicSession.findMany({
      include: { terms: { orderBy: { sequence: "asc" } }, _count: { select: { enrolments: true } } },
      orderBy: { startDate: "desc" },
    });
    res.json({
      items: sessions.map((session) => ({
        id: session.id,
        name: session.name,
        startDate: formatDateOnly(session.startDate),
        endDate: formatDateOnly(session.endDate),
        isCurrent: session.isCurrent,
        enrolments: session._count.enrolments,
        terms: session.terms.map((term) => ({
          id: term.id,
          name: term.name,
          sequence: term.sequence,
          startDate: formatDateOnly(term.startDate),
          endDate: formatDateOnly(term.endDate),
          isCurrent: term.isCurrent,
          sessionId: session.id,
          sessionName: session.name,
        })),
      })),
    });
  }),
);

router.post(
  "/sessions",
  requirePermission("academics.write"),
  asyncHandler(async (req, res) => {
    const body = validate(sessionSchema, req.body);
    validateSessionDates(body);
    if (await prisma.academicSession.findUnique({ where: { name: body.name } })) {
      throw conflict("An academic session with this name already exists.", "DUPLICATE_SESSION", { name: "This session name is already in use." });
    }
    const created = await prisma.$transaction(async (tx) => {
      if (body.isCurrent) await tx.academicSession.updateMany({ where: { isCurrent: true }, data: { isCurrent: false } });
      return tx.academicSession.create({
        data: { name: body.name, startDate: toDateOnly(body.startDate), endDate: toDateOnly(body.endDate), isCurrent: body.isCurrent },
      });
    });
    await audit(req, "SESSION_CREATED", { entityType: "AcademicSession", entityId: created.id, summary: `Created academic session ${created.name}` });
    res.status(201).json({
      message: "Academic session created.",
      item: { id: created.id, name: created.name, startDate: formatDateOnly(created.startDate), endDate: formatDateOnly(created.endDate), isCurrent: created.isCurrent },
    });
  }),
);

const sessionUpdateSchema = sessionSchema.partial();

router.patch(
  "/sessions/:id",
  requirePermission("academics.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const body = validate(sessionUpdateSchema, req.body);
    const existing = await prisma.academicSession.findUnique({ where: { id } });
    if (!existing) throw notFound("Academic session not found.");
    const next = {
      startDate: body.startDate ?? formatDateOnly(existing.startDate),
      endDate: body.endDate ?? formatDateOnly(existing.endDate),
    };
    validateSessionDates(next);
    if (body.name && body.name !== existing.name && (await prisma.academicSession.findUnique({ where: { name: body.name } }))) {
      throw conflict("An academic session with this name already exists.", "DUPLICATE_SESSION", { name: "This session name is already in use." });
    }
    const updated = await prisma.$transaction(async (tx) => {
      if (body.isCurrent) await tx.academicSession.updateMany({ where: { isCurrent: true, id: { not: id } }, data: { isCurrent: false } });
      return tx.academicSession.update({
        where: { id },
        data: {
          name: body.name ?? undefined,
          startDate: body.startDate ? toDateOnly(body.startDate) : undefined,
          endDate: body.endDate ? toDateOnly(body.endDate) : undefined,
          isCurrent: body.isCurrent ?? undefined,
        },
      });
    });
    await audit(req, "SESSION_UPDATED", { entityType: "AcademicSession", entityId: id, summary: `Updated academic session ${updated.name}` });
    res.json({ message: "Academic session updated.", item: { id: updated.id, name: updated.name, startDate: formatDateOnly(updated.startDate), endDate: formatDateOnly(updated.endDate), isCurrent: updated.isCurrent } });
  }),
);

router.delete(
  "/sessions/:id",
  requirePermission("academics.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const session = await prisma.academicSession.findUnique({ where: { id }, include: { terms: { include: { _count: { select: { assessments: true, feeStructures: true, invoices: true, assignments: true } } } }, _count: { select: { enrolments: true } } } });
    if (!session) throw notFound("Academic session not found.");
    const termRecords = session.terms.reduce((sum, term) => sum + term._count.assessments + term._count.feeStructures + term._count.invoices + term._count.assignments, 0);
    if (session._count.enrolments > 0 || termRecords > 0) {
      throw conflict("This session has enrolments or academic records and cannot be deleted.", "SESSION_HAS_RECORDS");
    }
    await prisma.academicSession.delete({ where: { id } });
    await audit(req, "SESSION_DELETED", { entityType: "AcademicSession", entityId: id, summary: `Deleted academic session ${session.name}` });
    res.json({ message: "Session deleted.", ok: true });
  }),
);

/* ------------------------------------------------------------ terms */

const termSchema = z.object({
  sessionId: idParam,
  name: requiredString("Term name", 3, 40),
  sequence: z.coerce.number().int().min(1, "Sequence must be 1 or higher.").max(10),
  startDate: dateOnlySchema,
  endDate: dateOnlySchema,
  isCurrent: z.boolean().optional().default(false),
});

router.post(
  "/terms",
  requirePermission("academics.write"),
  asyncHandler(async (req, res) => {
    const body = validate(termSchema, req.body);
    const fields = {};
    if (toDateOnly(body.endDate) <= toDateOnly(body.startDate)) fields.endDate = "End date must be after the start date.";
    const session = await prisma.academicSession.findUnique({ where: { id: body.sessionId } });
    if (!session) fields.sessionId = "Session not found.";
    if (Object.keys(fields).length) throw unprocessable("Please check the term details.", fields);
    if (await prisma.term.findUnique({ where: { sessionId_name: { sessionId: body.sessionId, name: body.name } } })) {
      throw conflict("This term already exists in the selected session.", "DUPLICATE_TERM", { name: "This term name is already used in this session." });
    }
    const created = await prisma.$transaction(async (tx) => {
      if (body.isCurrent) await tx.term.updateMany({ where: { isCurrent: true }, data: { isCurrent: false } });
      return tx.term.create({
        data: { sessionId: body.sessionId, name: body.name, sequence: body.sequence, startDate: toDateOnly(body.startDate), endDate: toDateOnly(body.endDate), isCurrent: body.isCurrent },
      });
    });
    await audit(req, "TERM_CREATED", { entityType: "Term", entityId: created.id, summary: `Created ${created.name} in ${session.name}` });
    res.status(201).json({ message: "Term created.", item: { id: created.id, sessionId: created.sessionId, name: created.name, sequence: created.sequence, startDate: formatDateOnly(created.startDate), endDate: formatDateOnly(created.endDate), isCurrent: created.isCurrent } });
  }),
);

const termUpdateSchema = termSchema.omit({ sessionId: true }).partial();

router.patch(
  "/terms/:id",
  requirePermission("academics.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const body = validate(termUpdateSchema, req.body);
    const existing = await prisma.term.findUnique({ where: { id } });
    if (!existing) throw notFound("Term not found.");
    const startDate = body.startDate ?? formatDateOnly(existing.startDate);
    const endDate = body.endDate ?? formatDateOnly(existing.endDate);
    if (toDateOnly(endDate) <= toDateOnly(startDate)) throw unprocessable("End date must be after the start date.", { endDate: "End date must be after the start date." });
    if (body.name && body.name !== existing.name) {
      const duplicate = await prisma.term.findUnique({ where: { sessionId_name: { sessionId: existing.sessionId, name: body.name } } });
      if (duplicate) throw conflict("A term with this name already exists in this session.", "DUPLICATE_TERM", { name: "This term name is already used in this session." });
    }
    const updated = await prisma.$transaction(async (tx) => {
      if (body.isCurrent) await tx.term.updateMany({ where: { isCurrent: true, id: { not: id } }, data: { isCurrent: false } });
      return tx.term.update({
        where: { id },
        data: {
          name: body.name ?? undefined,
          sequence: body.sequence ?? undefined,
          startDate: body.startDate ? toDateOnly(body.startDate) : undefined,
          endDate: body.endDate ? toDateOnly(body.endDate) : undefined,
          isCurrent: body.isCurrent ?? undefined,
        },
      });
    });
    await audit(req, "TERM_UPDATED", { entityType: "Term", entityId: id, summary: `Updated term ${updated.name}` });
    res.json({ message: "Term updated.", item: { id: updated.id, sessionId: updated.sessionId, name: updated.name, sequence: updated.sequence, startDate: formatDateOnly(updated.startDate), endDate: formatDateOnly(updated.endDate), isCurrent: updated.isCurrent } });
  }),
);

router.delete(
  "/terms/:id",
  requirePermission("academics.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const term = await prisma.term.findUnique({
      where: { id },
      include: { _count: { select: { assessments: true, feeStructures: true, invoices: true, assignments: true } } },
    });
    if (!term) throw notFound("Term not found.");
    const records = term._count.assessments + term._count.feeStructures + term._count.invoices + term._count.assignments;
    if (records > 0) throw conflict("This term has assessments, fees or assignments linked to it and cannot be deleted.", "TERM_HAS_RECORDS");
    await prisma.term.delete({ where: { id } });
    await audit(req, "TERM_DELETED", { entityType: "Term", entityId: id, summary: `Deleted term ${term.name}` });
    res.json({ message: "Term deleted.", ok: true });
  }),
);

/* ------------------------------------------------------------ subjects */

const subjectSchema = z.object({
  code: requiredString("Subject code", 2, 12).transform((value) => value.toUpperCase()),
  name: requiredString("Subject name", 2, 80),
  stage: optionalString(60),
  isActive: z.boolean().optional().default(true),
});

function subjectRows(subjects) {
  return subjects.map((subject) => ({
    id: subject.id,
    code: subject.code,
    name: subject.name,
    stage: subject.stage,
    isActive: subject.isActive,
    assignments: subject._count?.classSubjects ?? 0,
  }));
}

router.get(
  "/subjects",
  requirePermission("academics.read"),
  asyncHandler(async (req, res) => {
    const subjects = await prisma.subject.findMany({ include: { _count: { select: { classSubjects: true } } }, orderBy: { name: "asc" } });
    res.json({ items: subjectRows(subjects) });
  }),
);

router.post(
  "/subjects",
  requirePermission("academics.write"),
  asyncHandler(async (req, res) => {
    const body = validate(subjectSchema, req.body);
    if (await prisma.subject.findUnique({ where: { code: body.code } })) {
      throw conflict("A subject with this code already exists.", "DUPLICATE_SUBJECT", { code: "This subject code is already in use." });
    }
    const created = await prisma.subject.create({ data: body });
    await audit(req, "SUBJECT_CREATED", { entityType: "Subject", entityId: created.id, summary: `Created subject ${created.name} (${created.code})` });
    res.status(201).json({ message: "Subject created.", item: subjectRows([created])[0] });
  }),
);

const subjectUpdateSchema = subjectSchema.partial();

router.patch(
  "/subjects/:id",
  requirePermission("academics.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const body = validate(subjectUpdateSchema, req.body);
    const existing = await prisma.subject.findUnique({ where: { id } });
    if (!existing) throw notFound("Subject not found.");
    if (body.code && body.code !== existing.code && (await prisma.subject.findUnique({ where: { code: body.code } }))) {
      throw conflict("A subject with this code already exists.", "DUPLICATE_SUBJECT", { code: "This subject code is already in use." });
    }
    const updated = await prisma.subject.update({
      where: { id },
      data: { code: body.code ?? undefined, name: body.name ?? undefined, stage: body.stage === undefined ? undefined : body.stage, isActive: body.isActive ?? undefined },
    });
    await audit(req, "SUBJECT_UPDATED", { entityType: "Subject", entityId: id, summary: `Updated subject ${updated.name} (${updated.code})` });
    res.json({ message: "Subject updated.", item: subjectRows([{ ...updated, _count: { classSubjects: 0 } }])[0] });
  }),
);

router.delete(
  "/subjects/:id",
  requirePermission("academics.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const subject = await prisma.subject.findUnique({
      where: { id },
      include: { _count: { select: { classSubjects: true, assessments: true, assignments: true, timetableEntries: true } } },
    });
    if (!subject) throw notFound("Subject not found.");
    const records = subject._count.classSubjects + subject._count.assessments + subject._count.assignments + subject._count.timetableEntries;
    if (records > 0) throw conflict("This subject is linked to classes or records and cannot be deleted. You can make it inactive instead.", "SUBJECT_HAS_RECORDS");
    await prisma.subject.delete({ where: { id } });
    await audit(req, "SUBJECT_DELETED", { entityType: "Subject", entityId: id, summary: `Deleted subject ${subject.name}` });
    res.json({ message: "Subject deleted.", ok: true });
  }),
);

/* ------------------------------------------------------------ grading systems */

const bandSchema = z.object({
  minScore: z.coerce.number().min(0, "Minimum score cannot be below 0.").max(100, "Minimum score cannot exceed 100."),
  maxScore: z.coerce.number().min(0, "Maximum score cannot be below 0.").max(100, "Maximum score cannot exceed 100."),
  grade: requiredString("Grade", 1, 4).transform((value) => value.toUpperCase()),
  remark: requiredString("Remark", 2, 60),
});

const gradingSchema = z.object({
  name: requiredString("Grading system name", 2, 80),
  description: optionalString(300),
  caMax: z.coerce.number().int().min(0).max(100).optional().default(30),
  examMax: z.coerce.number().int().min(1).max(100).optional().default(70),
  isActive: z.boolean().optional().default(false),
  bands: z.array(bandSchema).min(1, "Add at least one grade band."),
});

function validateBands(bands) {
  const fields = {};
  const grades = new Set();
  const sorted = [...bands].sort((a, b) => a.minScore - b.minScore);
  for (let index = 0; index < sorted.length; index += 1) {
    const band = sorted[index];
    if (band.maxScore < band.minScore) {
      fields[`band-${index}`] = `Band ${band.grade}: maximum cannot be below minimum.`;
      continue;
    }
    if (grades.has(band.grade)) fields[`band-${index}`] = `Grade ${band.grade} is used more than once.`;
    grades.add(band.grade);
    if (index > 0 && band.minScore <= sorted[index - 1].maxScore) {
      fields[`band-${index}`] = `Band ${band.grade} overlaps with band ${sorted[index - 1].grade}.`;
    }
  }
  return fields;
}

function gradingRow(system) {
  return {
    id: system.id,
    name: system.name,
    description: system.description,
    caMax: system.caMax,
    examMax: system.examMax,
    isActive: system.isActive,
    bands: [...system.bands].sort((a, b) => Number(b.minScore) - Number(a.minScore)).map((band) => ({
      id: band.id,
      minScore: Number(band.minScore),
      maxScore: Number(band.maxScore),
      grade: band.grade,
      remark: band.remark,
    })),
  };
}

router.get(
  "/grading-systems",
  requirePermission("academics.read"),
  asyncHandler(async (req, res) => {
    const systems = await prisma.gradingSystem.findMany({ include: { bands: true }, orderBy: { id: "asc" } });
    res.json({ items: systems.map(gradingRow), defaultBands: DEFAULT_BANDS });
  }),
);

router.post(
  "/grading-systems",
  requirePermission("academics.write"),
  asyncHandler(async (req, res) => {
    const body = validate(gradingSchema, req.body);
    const bandFields = validateBands(body.bands);
    const fields = { ...bandFields };
    if (body.caMax <= 0) fields.caMax = "CA maximum must be greater than zero.";
    if (Object.keys(fields).length) throw unprocessable("Please check the grading bands.", fields);
    const created = await prisma.$transaction(async (tx) => {
      if (body.isActive) await tx.gradingSystem.updateMany({ where: { isActive: true }, data: { isActive: false } });
      return tx.gradingSystem.create({
        data: {
          name: body.name,
          description: body.description,
          caMax: body.caMax,
          examMax: body.examMax,
          isActive: body.isActive || (await tx.gradingSystem.count()) === 0,
          bands: {
            create: body.bands.map((band, index) => ({
              minScore: band.minScore,
              maxScore: band.maxScore,
              grade: band.grade,
              remark: band.remark,
              sortOrder: index + 1,
            })),
          },
        },
        include: { bands: true },
      });
    });
    await audit(req, "GRADING_SYSTEM_CREATED", { entityType: "GradingSystem", entityId: created.id, summary: `Created grading system ${created.name}` });
    res.status(201).json({ message: "Grading system created.", item: gradingRow(created) });
  }),
);

const gradingUpdateSchema = gradingSchema.partial();

router.patch(
  "/grading-systems/:id",
  requirePermission("academics.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const body = validate(gradingUpdateSchema, req.body);
    const existing = await prisma.gradingSystem.findUnique({ where: { id }, include: { bands: true } });
    if (!existing) throw notFound("Grading system not found.");
    if (body.bands) {
      const bandFields = validateBands(body.bands);
      if (Object.keys(bandFields).length) throw unprocessable("Please check the grading bands.", bandFields);
    }
    if (body.caMax === 0) throw unprocessable("CA maximum must be greater than zero.", { caMax: "CA maximum must be greater than zero." });
    const updated = await prisma.$transaction(async (tx) => {
      if (body.isActive) await tx.gradingSystem.updateMany({ where: { isActive: true, id: { not: id } }, data: { isActive: false } });
      if (body.bands) {
        await tx.gradingBand.deleteMany({ where: { gradingSystemId: id } });
        await tx.gradingBand.createMany({
          data: body.bands.map((band, index) => ({
            gradingSystemId: id,
            minScore: band.minScore,
            maxScore: band.maxScore,
            grade: band.grade,
            remark: band.remark,
            sortOrder: index + 1,
          })),
        });
      }
      return tx.gradingSystem.update({
        where: { id },
        data: {
          name: body.name ?? undefined,
          description: body.description === undefined ? undefined : body.description,
          caMax: body.caMax ?? undefined,
          examMax: body.examMax ?? undefined,
          isActive: body.isActive ?? undefined,
        },
        include: { bands: true },
      });
    });
    await audit(req, "GRADING_SYSTEM_UPDATED", { entityType: "GradingSystem", entityId: id, summary: `Updated grading system ${updated.name}` });
    res.json({ message: "Grading system updated.", item: gradingRow(updated) });
  }),
);

router.post(
  "/grading-systems/:id/activate",
  requirePermission("academics.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const existing = await prisma.gradingSystem.findUnique({ where: { id } });
    if (!existing) throw notFound("Grading system not found.");
    const updated = await prisma.$transaction(async (tx) => {
      await tx.gradingSystem.updateMany({ where: { isActive: true }, data: { isActive: false } });
      return tx.gradingSystem.update({ where: { id }, data: { isActive: true }, include: { bands: true } });
    });
    await audit(req, "GRADING_SYSTEM_ACTIVATED", { entityType: "GradingSystem", entityId: id, summary: `Activated grading system ${updated.name}` });
    res.json({ message: "Grading system activated.", item: gradingRow(updated) });
  }),
);

router.delete(
  "/grading-systems/:id",
  requirePermission("academics.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const existing = await prisma.gradingSystem.findUnique({ where: { id } });
    if (!existing) throw notFound("Grading system not found.");
    if (existing.isActive) throw conflict("The active grading system cannot be deleted. Activate another grading system first.", "GRADING_SYSTEM_ACTIVE");
    await prisma.gradingSystem.delete({ where: { id } });
    await audit(req, "GRADING_SYSTEM_DELETED", { entityType: "GradingSystem", entityId: id, summary: `Deleted grading system ${existing.name}` });
    res.json({ message: "Grading system deleted.", ok: true });
  }),
);

/* ------------------------------------------------------------ assessments overview */

router.get(
  "/assessments",
  requirePermission("academics.read"),
  asyncHandler(async (req, res) => {
    const assessments = await prisma.assessment.findMany({
      include: {
        class: true,
        subject: true,
        term: { include: { session: true } },
        _count: { select: { results: true } },
      },
      orderBy: [{ term: { startDate: "desc" } }, { class: { name: "asc" } }],
      take: 100,
    });
    res.json({
      items: assessments.map((item) => ({
        id: item.id,
        title: item.title,
        classId: item.classId,
        className: item.class.name,
        subjectId: item.subjectId,
        subjectName: item.subject.name,
        termId: item.termId,
        termName: item.term.name,
        sessionName: item.term.session.name,
        caMax: item.caMax,
        examMax: item.examMax,
        results: item._count.results,
      })),
    });
  }),
);

export default router;
