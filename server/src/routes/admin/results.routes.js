import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { requirePermission } from "../../lib/auth.js";
import { asyncHandler, conflict, notFound, unprocessable } from "../../lib/errors.js";
import { validate, idParam, optionalString, requiredString } from "../../lib/validation.js";
import { paginationFrom, paginated, numberOrNull } from "../../lib/pagination.js";
import { formatDateOnly } from "../../lib/time.js";
import { gradeResult } from "../../lib/grading.js";
import { audit } from "../../lib/audit.js";
import { notifyParentsOfClass, notifyUsers } from "../../lib/notifications.js";
import { fullName, round1 } from "../../services/summaries.js";

const router = Router();

function derivedStatus(results) {
  if (results.length === 0) return "EMPTY";
  const statuses = new Set(results.map((result) => result.status));
  if (statuses.has("DRAFT")) return "DRAFT";
  if (statuses.has("RETURNED")) return "RETURNED";
  if (statuses.has("SUBMITTED")) return "SUBMITTED";
  if ([...statuses].every((status) => status === "PUBLISHED")) return "PUBLISHED";
  if ([...statuses].every((status) => ["APPROVED", "PUBLISHED"].includes(status))) return "APPROVED";
  return "DRAFT";
}

async function assessmentBoard(assessmentId) {
  const assessment = await prisma.assessment.findUnique({
    where: { id: assessmentId },
    include: {
      class: true,
      subject: true,
      term: { include: { session: true } },
      results: { include: { student: true } },
    },
  });
  if (!assessment) throw notFound("Assessment not found.");
  const classSubject = await prisma.classSubject.findUnique({
    where: { classId_subjectId: { classId: assessment.classId, subjectId: assessment.subjectId } },
    include: { teacher: true },
  });
  const grading = await prisma.gradingSystem.findFirst({ where: { isActive: true }, include: { bands: { orderBy: { sortOrder: "asc" } } } });
  const results = [...assessment.results].sort((a, b) => fullName(a.student).localeCompare(fullName(b.student)));
  const totals = results.map((result) => Number(result.total)).filter((value) => Number.isFinite(value));
  const maxTotal = assessment.caMax + assessment.examMax;
  const passed = totals.filter((value) => maxTotal > 0 && (value / maxTotal) * 100 >= 50).length;
  const status = derivedStatus(results);
  return {
    assessment: {
      id: assessment.id,
      title: assessment.title,
      classId: assessment.classId,
      className: assessment.class.name,
      stage: assessment.class.stage,
      subjectId: assessment.subjectId,
      subjectName: assessment.subject.name,
      subjectCode: assessment.subject.code,
      termId: assessment.termId,
      termName: assessment.term.name,
      sessionName: assessment.term.session.name,
      caMax: assessment.caMax,
      examMax: assessment.examMax,
      teacher: classSubject?.teacher ? { id: classSubject.teacher.id, name: fullName(classSubject.teacher) } : null,
      status,
    },
    results: results.map((result) => ({
      id: result.id,
      studentId: result.studentId,
      studentName: fullName(result.student),
      admissionNumber: result.student.admissionNumber,
      caScore: numberOrNull(result.caScore),
      examScore: numberOrNull(result.examScore),
      total: numberOrNull(result.total),
      grade: result.grade,
      remark: result.remark,
      teacherRemark: result.teacherRemark,
      status: result.status,
      submittedAt: result.submittedAt,
      reviewedAt: result.reviewedAt,
      publishedAt: result.publishedAt,
      reviewNote: result.reviewNote,
    })),
    grading: grading
      ? { id: grading.id, name: grading.name, bands: grading.bands.map((band) => ({ minScore: Number(band.minScore), maxScore: Number(band.maxScore), grade: band.grade, remark: band.remark })) }
      : null,
    summary: {
      entries: results.length,
      average: totals.length ? round1(totals.reduce((sum, value) => sum + value, 0) / totals.length) : null,
      highest: totals.length ? Math.max(...totals) : null,
      lowest: totals.length ? Math.min(...totals) : null,
      passRate: totals.length ? Math.round((passed / totals.length) * 1000) / 10 : null,
      status,
    },
    permissions: {
      canApprove: results.some((result) => result.status === "SUBMITTED") && results.every((result) => ["SUBMITTED", "APPROVED", "PUBLISHED"].includes(result.status)),
      canPublish: results.length > 0 && results.every((result) => ["APPROVED", "PUBLISHED"].includes(result.status)) && results.some((result) => result.status === "APPROVED"),
      canReturn: results.some((result) => ["SUBMITTED", "APPROVED"].includes(result.status)),
    },
  };
}

router.get(
  "/",
  requirePermission("results.read.all"),
  asyncHandler(async (req, res) => {
    const { page, pageSize, skip, take } = paginationFrom(req.query, 10);
    const statusFilter = String(req.query.status ?? "").trim().toUpperCase();
    const classId = Number.parseInt(req.query.classId ?? "", 10) || null;
    const termId = Number.parseInt(req.query.termId ?? "", 10) || null;
    const search = String(req.query.search ?? "").trim().toLowerCase();

    const assessments = await prisma.assessment.findMany({
      where: { ...(classId ? { classId } : {}), ...(termId ? { termId } : {}) },
      include: {
        class: true,
        subject: true,
        term: { include: { session: true } },
        results: { select: { status: true, total: true } },
      },
      orderBy: [{ term: { startDate: "desc" } }, { class: { name: "asc" } }, { subject: { name: "asc" } }],
    });

    const rows = assessments
      .map((assessment) => {
        const status = derivedStatus(assessment.results);
        const totals = assessment.results.map((result) => Number(result.total)).filter((value) => Number.isFinite(value));
        const maxTotal = assessment.caMax + assessment.examMax;
        return {
          id: assessment.id,
          title: assessment.title,
          className: assessment.class.name,
          stage: assessment.class.stage,
          classId: assessment.classId,
          subjectName: assessment.subject.name,
          subjectId: assessment.subjectId,
          termId: assessment.termId,
          termName: assessment.term.name,
          sessionName: assessment.term.session.name,
          entries: assessment.results.length,
          average: totals.length ? round1(totals.reduce((sum, value) => sum + value, 0) / totals.length) : null,
          passRate: totals.length && maxTotal > 0 ? Math.round((totals.filter((value) => (value / maxTotal) * 100 >= 50).length / totals.length) * 1000) / 10 : null,
          status,
          lastUpdated: assessment.updatedAt,
        };
      })
      .filter((row) => !statusFilter || row.status === statusFilter)
      .filter((row) => !search || `${row.className} ${row.subjectName} ${row.teacher ?? ""}`.toLowerCase().includes(search));

    const statusCounts = {};
    for (const assessment of assessments) {
      const status = derivedStatus(assessment.results);
      statusCounts[status] = (statusCounts[status] ?? 0) + 1;
    }
    res.json({ ...paginated(rows.slice(skip, skip + take), rows.length, { page, pageSize }), statusCounts });
  }),
);

router.get(
  "/assessment/:id",
  requirePermission("results.read.all"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    res.json(await assessmentBoard(id));
  }),
);

router.post(
  "/assessment/:id/approve",
  requirePermission("results.review"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const board = await assessmentBoard(id);
    if (board.results.length === 0) throw unprocessable("This assessment has no results to approve.", { results: "No results entered." });
    if (!board.results.some((result) => result.status === "SUBMITTED") && board.results.every((result) => ["APPROVED", "PUBLISHED"].includes(result.status))) {
      throw conflict("These results are already approved. Publish them when you are ready.");
    }
    if (board.results.some((result) => ["DRAFT", "RETURNED"].includes(result.status))) {
      throw conflict("Some results are still drafts or were returned to the teacher. Ask the teacher to resubmit before approving.");
    }
    const now = new Date();
    await prisma.result.updateMany({
      where: { assessmentId: id, status: "SUBMITTED" },
      data: { status: "APPROVED", reviewedById: req.user.id, reviewedAt: now, reviewNote: null },
    });
    const classSubject = await prisma.classSubject.findUnique({
      where: { classId_subjectId: { classId: board.assessment.classId, subjectId: board.assessment.subjectId } },
      include: { teacher: true },
    });
    if (classSubject?.teacher?.userId) {
      await notifyUsers([classSubject.teacher.userId], {
        type: "RESULT",
        title: "Results approved",
        body: `${board.assessment.subjectName} results for ${board.assessment.className} (${board.assessment.termName}) were approved.`,
        link: "/teacher/dashboard",
      });
    }
    await audit(req, "RESULTS_APPROVED", {
      entityType: "Assessment",
      entityId: id,
      summary: `Approved ${board.results.length} results: ${board.assessment.subjectName} · ${board.assessment.className} · ${board.assessment.termName}`,
    });
    res.json({ message: "Results approved. You can now publish them to parents.", ...(await assessmentBoard(id)) });
  }),
);

const returnSchema = z.object({ note: requiredString("Reason", 3, 500) });

router.post(
  "/assessment/:id/return",
  requirePermission("results.review"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const { note } = validate(returnSchema, req.body);
    const board = await assessmentBoard(id);
    if (!board.results.some((result) => ["SUBMITTED", "APPROVED"].includes(result.status))) {
      throw conflict("Only submitted or approved results can be returned to the teacher.");
    }
    if (board.results.some((result) => result.status === "PUBLISHED")) {
      throw conflict("Published results cannot be returned.");
    }
    const now = new Date();
    await prisma.result.updateMany({
      where: { assessmentId: id, status: { in: ["SUBMITTED", "APPROVED"] } },
      data: { status: "RETURNED", reviewedById: req.user.id, reviewedAt: now, reviewNote: note },
    });
    const classSubject = await prisma.classSubject.findUnique({
      where: { classId_subjectId: { classId: board.assessment.classId, subjectId: board.assessment.subjectId } },
      include: { teacher: true },
    });
    if (classSubject?.teacher?.userId) {
      await notifyUsers([classSubject.teacher.userId], {
        type: "RESULT",
        title: "Results returned for correction",
        body: `${board.assessment.subjectName} results for ${board.assessment.className} were returned: ${note}`,
        link: "/teacher/dashboard",
      });
    }
    await audit(req, "RESULTS_RETURNED", {
      entityType: "Assessment",
      entityId: id,
      summary: `Returned results to teacher: ${board.assessment.subjectName} · ${board.assessment.className} — ${note}`,
    });
    res.json({ message: "Results returned to the teacher for correction.", ...(await assessmentBoard(id)) });
  }),
);

router.post(
  "/assessment/:id/publish",
  requirePermission("results.review"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const board = await assessmentBoard(id);
    if (board.results.length === 0) throw unprocessable("There are no results to publish.", { results: "No results entered." });
    if (board.results.some((result) => ["DRAFT", "RETURNED", "SUBMITTED"].includes(result.status))) {
      throw conflict("Approve all results before publishing. Results that are draft, returned or awaiting approval stay hidden from parents.");
    }
    if (board.results.every((result) => result.status === "PUBLISHED")) {
      throw conflict("These results are already published.");
    }
    const now = new Date();
    await prisma.result.updateMany({
      where: { assessmentId: id, status: "APPROVED" },
      data: { status: "PUBLISHED", publishedAt: now, reviewedById: req.user.id, reviewedAt: now },
    });
    await notifyParentsOfClass(board.assessment.classId, {
      type: "RESULT",
      title: "Results published",
      body: `${board.assessment.subjectName} results for ${board.assessment.className} (${board.assessment.termName}) are now available in the Parent Portal.`,
      link: "/portal/dashboard",
    });
    await audit(req, "RESULTS_PUBLISHED", {
      entityType: "Assessment",
      entityId: id,
      summary: `Published ${board.assessment.subjectName} results for ${board.assessment.className} (${board.assessment.termName})`,
    });
    res.json({ message: "Results published. Parents can now view them and the report card is available.", ...(await assessmentBoard(id)) });
  }),
);

/* Recompute derived grade for a single result line (used when an administrator corrects a mark). */
const resultEditSchema = z.object({
  caScore: z.union([z.literal(""), z.null(), z.coerce.number().finite()]).optional(),
  examScore: z.union([z.literal(""), z.null(), z.coerce.number().finite()]).optional(),
  teacherRemark: optionalString(500),
});

router.patch(
  "/assessment/:id/results/:resultId",
  requirePermission("results.review"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const resultId = validate(idParam, req.params.resultId);
    const body = validate(resultEditSchema, req.body);
    const assessment = await prisma.assessment.findUnique({ where: { id } });
    const result = await prisma.result.findFirst({ where: { id: resultId, assessmentId: id } });
    if (!assessment || !result) throw notFound("Result not found.");
    if (["PUBLISHED"].includes(result.status)) throw conflict("Published results cannot be edited. Publish updates only after the teacher or administrator corrects them through a new cycle.");
    if (["SUBMITTED", "APPROVED"].includes(result.status)) {
      throw conflict("Return the results to the teacher before editing marks.");
    }
    const caScore = body.caScore === undefined ? (result.caScore == null ? null : Number(result.caScore)) : body.caScore === "" ? null : body.caScore;
    const examScore = body.examScore === undefined ? (result.examScore == null ? null : Number(result.examScore)) : body.examScore === "" ? null : body.examScore;
    const fields = {};
    if (caScore != null && (caScore < 0 || caScore > assessment.caMax)) fields.caScore = `CA score must be between 0 and ${assessment.caMax}.`;
    if (examScore != null && (examScore < 0 || examScore > assessment.examMax)) fields.examScore = `Exam score must be between 0 and ${assessment.examMax}.`;
    if (Object.keys(fields).length) throw unprocessable("Check the score limits.", fields);
    const grading = await prisma.gradingSystem.findFirst({ where: { isActive: true }, include: { bands: true } });
    const graded = gradeResult({
      caScore,
      examScore,
      caMax: assessment.caMax,
      examMax: assessment.examMax,
      bands: grading?.bands?.length ? grading.bands : undefined,
    });
    await prisma.result.update({
      where: { id: resultId },
      data: { caScore, examScore, total: graded.total, grade: graded.grade, remark: graded.remark, teacherRemark: body.teacherRemark === undefined ? result.teacherRemark : body.teacherRemark },
    });
    await audit(req, "RESULT_UPDATED", { entityType: "Result", entityId: resultId, summary: `Administrator corrected a result on assessment ${id}` });
    res.json({ message: "Result updated.", ...(await assessmentBoard(id)) });
  }),
);

export default router;
