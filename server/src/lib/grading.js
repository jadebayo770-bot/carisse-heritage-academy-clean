import { prisma } from "../db.js";

export const DEFAULT_BANDS = [
  { minScore: 80, maxScore: 100, grade: "A", remark: "Excellent", sortOrder: 1 },
  { minScore: 70, maxScore: 79.99, grade: "B", remark: "Very good", sortOrder: 2 },
  { minScore: 60, maxScore: 69.99, grade: "C", remark: "Good", sortOrder: 3 },
  { minScore: 50, maxScore: 59.99, grade: "D", remark: "Fair", sortOrder: 4 },
  { minScore: 40, maxScore: 49.99, grade: "E", remark: "Pass", sortOrder: 5 },
  { minScore: 0, maxScore: 39.99, grade: "F", remark: "Needs support", sortOrder: 6 },
];

export async function getActiveGradingSystem() {
  return prisma.gradingSystem.findFirst({
    where: { isActive: true },
    include: { bands: { orderBy: { sortOrder: "asc" } } },
  });
}

/** Returns { grade, remark, total } for a CA + exam pair using grading bands. */
export function gradeResult({ caScore, examScore, caMax = 30, examMax = 70, bands = DEFAULT_BANDS }) {
  const ca = caScore == null || caScore === "" ? null : Number(caScore);
  const exam = examScore == null || examScore === "" ? null : Number(examScore);
  if (ca == null && exam == null) return { total: null, grade: null, remark: null };
  const total = Number(((ca ?? 0) + (exam ?? 0)).toFixed(2));
  const percentage = caMax + examMax > 0 ? (total / (caMax + examMax)) * 100 : 0;
  const band =
    bands.find((entry) => percentage >= Number(entry.minScore) && percentage <= Number(entry.maxScore)) ?? null;
  return {
    total,
    grade: band?.grade ?? null,
    remark: band?.remark ?? null,
  };
}

export async function getCurrentTerm() {
  const current = await prisma.term.findFirst({
    where: { isCurrent: true },
    include: { session: true },
    orderBy: { startDate: "desc" },
  });
  if (current) return current;
  return prisma.term.findFirst({
    include: { session: true },
    orderBy: [{ session: { startDate: "desc" } }, { sequence: "desc" }],
  });
}

export async function getCurrentSession() {
  const current = await prisma.academicSession.findFirst({ where: { isCurrent: true } });
  if (current) return current;
  return prisma.academicSession.findFirst({ orderBy: { startDate: "desc" } });
}

/** Returns the active class for a student in a session (or the current session). */
export async function currentEnrollment(studentId, sessionId = null) {
  const where = { studentId, status: "ACTIVE" };
  if (sessionId) {
    where.sessionId = sessionId;
  } else {
    const session = await getCurrentSession();
    if (!session) return null;
    where.sessionId = session.id;
  }
  return prisma.enrollment.findFirst({
    where,
    include: { class: true, session: true },
    orderBy: { enrolledAt: "desc" },
  });
}
