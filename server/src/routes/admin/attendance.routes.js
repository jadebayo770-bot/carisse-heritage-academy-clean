import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { requirePermission } from "../../lib/auth.js";
import { asyncHandler, notFound, unprocessable } from "../../lib/errors.js";
import { validate, idParam, dateOnlySchema } from "../../lib/validation.js";
import { formatDateOnly, monthRange, currentMonth, todayDateOnly, toDateOnly } from "../../lib/time.js";
import { getCurrentSession } from "../../lib/grading.js";
import { fullName, rateOf } from "../../services/summaries.js";

const router = Router();

function emptyCounts() {
  return { present: 0, absent: 0, late: 0, excused: 0, total: 0 };
}

function addCounts(target, status, count = 1) {
  target[status.toLowerCase()] += count;
  target.total += count;
}

router.get(
  "/summary",
  requirePermission("attendance.read.all"),
  asyncHandler(async (req, res) => {
    const query = z.object({ date: dateOnlySchema.optional() }).parse(req.query);
    const date = query.date ? toDateOnly(query.date) : todayDateOnly();
    if (date.getTime() > todayDateOnly().getTime()) throw unprocessable("Choose today or an earlier date.", { date: "Future dates are not available." });
    const session = await getCurrentSession();
    const classes = await prisma.schoolClass.findMany({ where: { isActive: true }, include: { classTeacher: true }, orderBy: { name: "asc" } });
    const [enrolments, records] = await Promise.all([
      session
        ? prisma.enrollment.findMany({ where: { sessionId: session.id, status: "ACTIVE" }, select: { classId: true } })
        : [],
      prisma.attendance.findMany({ where: { date, classId: { in: classes.map((item) => item.id) } }, select: { classId: true, status: true } }),
    ]);
    const overall = emptyCounts();
    const items = classes.map((classroom) => {
      const counts = emptyCounts();
      const roster = enrolments.filter((entry) => entry.classId === classroom.id).length;
      for (const record of records.filter((entry) => entry.classId === classroom.id)) {
        addCounts(counts, record.status);
        addCounts(overall, record.status);
      }
      return {
        classId: classroom.id,
        className: classroom.name,
        stage: classroom.stage,
        classTeacher: classroom.classTeacher ? fullName(classroom.classTeacher) : null,
        roster,
        recorded: counts.total,
        ...counts,
        rate: rateOf(counts),
      };
    });
    res.json({
      date: formatDateOnly(date),
      today: formatDateOnly(todayDateOnly()),
      overall: { ...overall, rate: rateOf(overall) },
      items,
    });
  }),
);

router.get(
  "/trends",
  requirePermission("attendance.read.all"),
  asyncHandler(async (req, res) => {
    const months = Math.min(12, Math.max(1, Number.parseInt(req.query.months ?? "6", 10) || 6));
    const now = new Date();
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));
    const records = await prisma.attendance.findMany({ where: { date: { gte: start } }, select: { date: true, status: true } });
    const buckets = new Map();
    for (let offset = months - 1; offset >= 0; offset -= 1) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      buckets.set(key, { month: key, label: d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" }), ...emptyCounts() });
    }
    for (const record of records) {
      const key = formatDateOnly(record.date).slice(0, 7);
      const bucket = buckets.get(key);
      if (bucket) addCounts(bucket, record.status);
    }
    res.json({
      items: [...buckets.values()].map((bucket) => ({ ...bucket, rate: rateOf(bucket) })),
    });
  }),
);

router.get(
  "/classes",
  requirePermission("attendance.read.all"),
  asyncHandler(async (req, res) => {
    const month = req.query.month ? String(req.query.month) : currentMonth();
    const range = monthRange(month);
    if (!range) throw unprocessable("Choose a valid month.", { month: "Use YYYY-MM." });
    const session = await getCurrentSession();
    const classes = await prisma.schoolClass.findMany({ where: { isActive: true }, include: { classTeacher: true }, orderBy: { name: "asc" } });
    const [enrolments, records] = await Promise.all([
      session ? prisma.enrollment.findMany({ where: { sessionId: session.id, status: "ACTIVE" }, select: { classId: true } }) : [],
      prisma.attendance.findMany({ where: { date: { gte: range.start, lt: range.end } }, select: { classId: true, date: true, status: true } }),
    ]);
    const overall = emptyCounts();
    const items = classes.map((classroom) => {
      const counts = emptyCounts();
      const days = new Set();
      for (const record of records.filter((entry) => entry.classId === classroom.id)) {
        addCounts(counts, record.status);
        addCounts(overall, record.status);
        days.add(formatDateOnly(record.date));
      }
      return {
        classId: classroom.id,
        className: classroom.name,
        stage: classroom.stage,
        classTeacher: classroom.classTeacher ? fullName(classroom.classTeacher) : null,
        roster: enrolments.filter((entry) => entry.classId === classroom.id).length,
        recordedDays: days.size,
        ...counts,
        rate: rateOf(counts),
      };
    });
    res.json({ month, overall: { ...overall, rate: rateOf(overall) }, items });
  }),
);

router.get(
  "/class/:id/report",
  requirePermission("attendance.read.all"),
  asyncHandler(async (req, res) => {
    const classId = validate(idParam, req.params.id);
    const month = req.query.month ? String(req.query.month) : currentMonth();
    const range = monthRange(month);
    if (!range) throw unprocessable("Choose a valid month.", { month: "Use YYYY-MM." });
    const classroom = await prisma.schoolClass.findUnique({ where: { id: classId }, include: { classTeacher: true } });
    if (!classroom) throw notFound("Class not found.");
    const session = await getCurrentSession();
    const enrolments = session
      ? await prisma.enrollment.findMany({
          where: { classId, sessionId: session.id, status: "ACTIVE" },
          include: { student: true },
          orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }],
        })
      : [];
    const records = await prisma.attendance.findMany({ where: { classId, date: { gte: range.start, lt: range.end } }, orderBy: { date: "asc" } });
    const byStudent = new Map(enrolments.map((entry) => [entry.studentId, emptyCounts()]));
    const byDate = new Map();
    for (const record of records) {
      const student = byStudent.get(record.studentId);
      if (student) addCounts(student, record.status);
      const key = formatDateOnly(record.date);
      const day = byDate.get(key) ?? { date: key, ...emptyCounts() };
      addCounts(day, record.status);
      byDate.set(key, day);
    }
    const total = emptyCounts();
    for (const counts of byStudent.values()) {
      total.present += counts.present;
      total.absent += counts.absent;
      total.late += counts.late;
      total.excused += counts.excused;
      total.total += counts.total;
    }
    res.json({
      class: { id: classroom.id, name: classroom.name, stage: classroom.stage, classTeacher: classroom.classTeacher ? fullName(classroom.classTeacher) : null },
      month,
      summary: { ...total, rate: rateOf(total) },
      students: enrolments.map((entry) => {
        const counts = byStudent.get(entry.studentId) ?? emptyCounts();
        return {
          id: entry.student.id,
          name: fullName(entry.student),
          admissionNumber: entry.student.admissionNumber,
          ...counts,
          rate: rateOf(counts),
        };
      }),
      days: [...byDate.values()].map((day) => ({ ...day, rate: rateOf(day) })),
    });
  }),
);

export default router;
