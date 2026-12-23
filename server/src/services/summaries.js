import { prisma } from "../db.js";
import { getActiveGradingSystem, getCurrentSession, getCurrentTerm, gradeResult } from "../lib/grading.js";
import { formatDateOnly, todayDateOnly } from "../lib/time.js";

export function fullName(person) {
  return [person?.firstName, person?.lastName].filter(Boolean).join(" ").trim() || person?.name || "";
}

export function initialsOf(person) {
  return [person?.firstName, person?.lastName]
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function round1(value) {
  return value == null || Number.isNaN(Number(value)) ? null : Math.round(Number(value) * 10) / 10;
}

export function rateOf({ present = 0, late = 0, total = 0 }) {
  if (!total) return null;
  return Math.round(((present + late) / total) * 1000) / 10;
}

/** Attendance totals per student. Rate = (present + late) / recorded days. */
export async function attendanceStatsForStudents(studentIds, { from = null, to = null } = {}) {
  const ids = [...new Set(studentIds)].filter(Boolean);
  const result = new Map(ids.map((id) => [id, { present: 0, absent: 0, late: 0, excused: 0, total: 0, rate: null }]));
  if (ids.length === 0) return result;
  const where = { studentId: { in: ids } };
  if (from || to) {
    where.date = {};
    if (from) where.date.gte = from;
    if (to) where.date.lte = to;
  }
  const groups = await prisma.attendance.groupBy({
    by: ["studentId", "status"],
    where,
    _count: { _all: true },
  });
  for (const group of groups) {
    const entry = result.get(group.studentId);
    if (!entry) continue;
    const key = group.status.toLowerCase();
    entry[key] += group._count._all;
    entry.total += group._count._all;
  }
  for (const entry of result.values()) entry.rate = rateOf(entry);
  return result;
}

export async function feeStatsForStudents(studentIds, { termId = null } = {}) {
  const ids = [...new Set(studentIds)].filter(Boolean);
  const result = new Map(ids.map((id) => [id, { invoiced: 0, paid: 0, outstanding: 0, status: "NO_INVOICE" }]));
  if (ids.length === 0) return result;
  const invoices = await prisma.invoice.findMany({
    where: { studentId: { in: ids }, status: { not: "CANCELLED" }, ...(termId ? { termId } : {}) },
    include: { payments: { where: { status: "COMPLETED" }, select: { amount: true } } },
  });
  for (const invoice of invoices) {
    const entry = result.get(invoice.studentId);
    if (!entry) continue;
    entry.invoiced += Number(invoice.totalAmount);
    entry.paid += invoice.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
  }
  for (const entry of result.values()) {
    entry.outstanding = Math.max(0, Math.round((entry.invoiced - entry.paid) * 100) / 100);
    if (entry.invoiced === 0) entry.status = "NO_INVOICE";
    else if (entry.outstanding <= 0) entry.status = "PAID";
    else if (entry.paid > 0) entry.status = "PARTIAL";
    else entry.status = "UNPAID";
  }
  return result;
}

export function serializeResult(result) {
  const assessment = result.assessment;
  return {
    id: result.id,
    subjectId: assessment?.subjectId ?? null,
    subject: assessment?.subject?.name ?? null,
    subjectCode: assessment?.subject?.code ?? null,
    caScore: result.caScore == null ? null : Number(result.caScore),
    examScore: result.examScore == null ? null : Number(result.examScore),
    caMax: assessment?.caMax ?? 30,
    examMax: assessment?.examMax ?? 70,
    total: result.total == null ? null : Number(result.total),
    grade: result.grade,
    remark: result.remark,
    teacherRemark: result.teacherRemark,
    status: result.status,
    submittedAt: result.submittedAt,
    reviewedAt: result.reviewedAt,
    publishedAt: result.publishedAt,
    reviewNote: result.reviewNote,
    termId: assessment?.termId ?? null,
    className: assessment?.class?.name ?? null,
  };
}

export async function publishedResultsForStudent(studentId, termId = null) {
  const where = { studentId, status: "PUBLISHED", assessment: termId ? { termId } : undefined };
  const results = await prisma.result.findMany({
    where,
    include: { assessment: { include: { subject: true, term: { include: { session: true } }, class: true } } },
    orderBy: { assessment: { subject: { name: "asc" } } },
  });
  const totals = results.map((result) => Number(result.total ?? 0)).filter((value, index) => results[index]?.total != null);
  const average = totals.length ? round1(totals.reduce((sum, value) => sum + value, 0) / totals.length) : null;
  // Highest grade label according to band order (A is best when present).
  const gradeOrder = ["A", "B", "C", "D", "E", "F"];
  const grades = results.map((result) => result.grade).filter(Boolean);
  const bestGrade = gradeOrder.find((grade) => grades.includes(grade)) ?? grades[0] ?? null;
  const term = results[0]?.assessment?.term ?? null;
  return {
    results: results.map(serializeResult),
    average,
    bestGrade,
    subjectCount: results.length,
    term: term ? { id: term.id, name: term.name, sessionId: term.sessionId, sessionName: term.session?.name } : null,
  };
}

/** Terms in which a student has published results, newest first. */
export async function publishedTermsForStudent(studentId) {
  const rows = await prisma.result.findMany({
    where: { studentId, status: "PUBLISHED" },
    select: { assessment: { select: { termId: true } } },
    distinct: ["assessmentId"],
  });
  const termIds = [...new Set(rows.map((row) => row.assessment.termId))];
  if (termIds.length === 0) return [];
  const terms = await prisma.term.findMany({
    where: { id: { in: termIds } },
    include: { session: true },
    orderBy: [{ session: { startDate: "desc" } }, { sequence: "desc" }],
  });
  return terms.map((term) => ({ id: term.id, name: term.name, sessionName: term.session.name, sessionId: term.sessionId }));
}

/** The current class (enrolment) for each student in the current session. */
export async function currentClassByStudent(studentIds, sessionId = null) {
  const ids = [...new Set(studentIds)].filter(Boolean);
  const map = new Map();
  if (ids.length === 0) return map;
  const session = sessionId ?? (await getCurrentSession())?.id;
  if (!session) return map;
  const enrolments = await prisma.enrollment.findMany({
    where: { studentId: { in: ids }, sessionId: session },
    include: {
      class: {
        include: {
          classTeacher: true,
          classSubjects: { include: { subject: true } },
        },
      },
    },
  });
  for (const enrolment of enrolments) {
    if (enrolment.status === "ACTIVE" || !map.has(enrolment.studentId)) {
      map.set(enrolment.studentId, { enrolment, class: enrolment.class, sessionId: session });
    }
  }
  return map;
}

export function assignmentStatusFor(submission, dueDate) {
  const now = Date.now();
  if (submission?.status === "GRADED") return "Graded";
  if (submission?.status === "SUBMITTED") return "Submitted";
  if (submission?.status === "LATE") return "Late";
  const due = new Date(dueDate).getTime();
  if (due < now) return "Overdue";
  if (due - now <= 3 * 24 * 60 * 60 * 1000) return "Due soon";
  return "Pending";
}

export async function assignmentsForStudents(students) {
  // students: [{ id, classId }]
  const classIds = [...new Set(students.map((student) => student.classId).filter(Boolean))];
  if (classIds.length === 0) return [];
  const assignments = await prisma.assignment.findMany({
    where: { classId: { in: classIds }, status: "PUBLISHED" },
    include: {
      subject: true,
      teacher: true,
      class: true,
      submissions: true,
    },
    orderBy: { dueDate: "asc" },
  });
  const rows = [];
  for (const student of students) {
    for (const assignment of assignments) {
      if (assignment.classId !== student.classId) continue;
      const submission = assignment.submissions.find((entry) => entry.studentId === student.id) ?? null;
      rows.push({
        id: assignment.id,
        studentId: student.id,
        studentName: student.name,
        title: assignment.title,
        description: assignment.description,
        subject: assignment.subject.name,
        className: assignment.class.name,
        teacher: fullName(assignment.teacher),
        dueDate: formatDateOnly(assignment.dueDate),
        maxScore: assignment.maxScore,
        status: assignmentStatusFor(submission, assignment.dueDate),
        score: submission?.score == null ? null : Number(submission.score),
        feedback: submission?.feedback ?? null,
        submittedAt: submission?.submittedAt ?? null,
      });
    }
  }
  return rows;
}

export async function announcementList(audience, { limit = null } = {}) {
  const items = await prisma.announcement.findMany({
    where: {
      status: "PUBLISHED",
      audience: { in: ["ALL", audience] },
      OR: [{ publishedAt: null }, { publishedAt: { lte: new Date() } }],
    },
    orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }, { createdAt: "desc" }],
    take: limit ?? undefined,
  });
  return items.map((item) => ({
    id: item.id,
    title: item.title,
    body: item.body,
    tag: item.tag || "General",
    pinned: item.isPinned,
    date: formatDateOnly(item.publishedAt ?? item.createdAt),
    publishedAt: item.publishedAt ?? item.createdAt,
  }));
}

export async function eventList(audience, { upcomingOnly = false } = {}) {
  const today = todayDateOnly();
  const items = await prisma.event.findMany({
    where: {
      audience: { in: ["ALL", audience] },
      ...(upcomingOnly ? { OR: [{ startDate: { gte: today } }, { endDate: { gte: today } }] } : {}),
    },
    orderBy: [{ startDate: "asc" }, { startTime: "asc" }],
  });
  return items.map((item) => ({
    id: item.id,
    title: item.title,
    description: item.description,
    location: item.location,
    startDate: formatDateOnly(item.startDate),
    endDate: formatDateOnly(item.endDate),
    startTime: item.startTime,
    type: item.type,
    audience: item.audience,
    upcoming: (item.endDate ?? item.startDate) >= today,
  }));
}

export function resultHeat(status) {
  const order = { DRAFT: 0, RETURNED: 1, SUBMITTED: 2, APPROVED: 3, PUBLISHED: 4 };
  return order[status] ?? 0;
}

export { gradeResult, getActiveGradingSystem, getCurrentTerm, getCurrentSession };
