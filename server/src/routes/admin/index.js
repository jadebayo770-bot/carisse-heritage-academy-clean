import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { requireAuth, requirePermission, requireRole } from "../../lib/auth.js";
import { asyncHandler } from "../../lib/errors.js";
import { validate } from "../../lib/validation.js";
import { formatDateOnly, todayDateOnly, monthRange } from "../../lib/time.js";
import { getActiveGradingSystem, getCurrentSession, getCurrentTerm } from "../../lib/grading.js";
import { fullName, rateOf } from "../../services/summaries.js";
import studentsRouter from "./students.routes.js";
import peopleRouter from "./people.routes.js";
import classesRouter from "./classes.routes.js";
import academicsRouter from "./academics.routes.js";
import resultsRouter from "./results.routes.js";
import attendanceRouter from "./attendance.routes.js";
import financeRouter from "./finance.routes.js";
import communicationRouter from "./communication.routes.js";
import timetableRouter from "./timetable.routes.js";
import systemRouter from "./system.routes.js";
import importRouter from "./import.routes.js";

const router = Router();
router.use(requireAuth, requireRole("ADMIN"), requirePermission("portal.admin"));

router.get(
  "/overview",
  asyncHandler(async (req, res) => {
    const today = todayDateOnly();
    const session = await getCurrentSession();
    const term = await getCurrentTerm();
    const grading = await getActiveGradingSystem();

    const [studentCount, teacherCount, parentCount, classCount, todayGroups, overallGroups, stages, invoices, recentLogs, pendingGroups] =
      await Promise.all([
        prisma.student.count({ where: { status: "ACTIVE" } }),
        prisma.teacher.count({ where: { isActive: true } }),
        prisma.parent.count(),
        prisma.schoolClass.count({ where: { isActive: true } }),
        prisma.attendance.groupBy({ by: ["status"], where: { date: today }, _count: { _all: true } }),
        prisma.attendance.groupBy({ by: ["status"], where: { date: { gte: new Date(Date.now() - 30 * 86400000) } }, _count: { _all: true } }),
        session
          ? prisma.enrollment.findMany({
              where: { sessionId: session.id, status: "ACTIVE" },
              select: { class: { select: { stage: true } } },
            })
          : [],
        prisma.invoice.findMany({
          where: { status: { not: "CANCELLED" } },
          include: { payments: { where: { status: "COMPLETED" }, select: { amount: true } }, term: { include: { session: true } } },
        }),
        prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 10, include: { actor: true } }),
        prisma.result.groupBy({ by: ["assessmentId"], where: { status: "SUBMITTED" } }),
      ]);

    const todayTotals = { present: 0, absent: 0, late: 0, excused: 0, total: 0 };
    for (const group of todayGroups) {
      todayTotals[group.status.toLowerCase()] = group._count._all;
      todayTotals.total += group._count._all;
    }
    const overallTotals = { present: 0, absent: 0, late: 0, excused: 0, total: 0 };
    for (const group of overallGroups) {
      overallTotals[group.status.toLowerCase()] = group._count._all;
      overallTotals.total += group._count._all;
    }

    const stageMap = new Map();
    for (const row of stages) {
      stageMap.set(row.class.stage, (stageMap.get(row.class.stage) ?? 0) + 1);
    }
    const stageOrder = ["Early Years", "Primary", "Junior Secondary", "Senior Secondary"];
    const enrolmentByStage = [...stageMap.entries()]
      .sort((a, b) => (stageOrder.indexOf(a[0]) + 99) % 100 - ((stageOrder.indexOf(b[0]) + 99) % 100))
      .map(([label, value]) => ({ label, value }));

    let invoiced = 0;
    let collected = 0;
    const monthMap = new Map();
    for (let offset = 5; offset >= 0; offset -= 1) {
      const now = new Date();
      const d = new Date(Date.UTC(now.getFullYear(), now.getMonth() - offset, 1));
      monthMap.set(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`, 0);
    }
    for (const invoice of invoices) {
      invoiced += Number(invoice.totalAmount);
      for (const payment of invoice.payments) collected += Number(payment.amount);
    }
    const recentPayments = await prisma.payment.findMany({
      where: { status: "COMPLETED", paidAt: { gte: new Date(Date.now() - 190 * 86400000) } },
      select: { paidAt: true, amount: true },
    });
    for (const payment of recentPayments) {
      const key = `${payment.paidAt.getFullYear()}-${String(payment.paidAt.getMonth() + 1).padStart(2, "0")}`;
      if (monthMap.has(key)) monthMap.set(key, monthMap.get(key) + Number(payment.amount));
    }
    const feeCollectionTrend = [...monthMap.entries()].map(([key, value]) => ({
      month: new Date(`${key}-01T00:00:00Z`).toLocaleString("en-GB", { month: "short", timeZone: "UTC" }),
      value: Math.round(value),
    }));

    const classRows = session
      ? await prisma.schoolClass.findMany({
          where: { isActive: true },
          include: { classTeacher: true, _count: { select: { enrolments: { where: { sessionId: session.id, status: "ACTIVE" } } } } },
          orderBy: { name: "asc" },
        })
      : [];

    res.json({
      currentSession: session ? { id: session.id, name: session.name } : null,
      currentTerm: term ? { id: term.id, name: term.name, sessionName: term.session.name } : null,
      gradingSystem: grading ? { name: grading.name, caMax: grading.caMax, examMax: grading.examMax } : null,
      counts: { students: studentCount, teachers: teacherCount, parents: parentCount, classes: classCount },
      attendance: {
        today: { ...todayTotals, rate: rateOf(todayTotals), date: formatDateOnly(today) },
        last30Days: { ...overallTotals, rate: rateOf(overallTotals) },
      },
      finance: {
        invoiced: Math.round(invoiced * 100) / 100,
        collected: Math.round(collected * 100) / 100,
        outstanding: Math.max(0, Math.round((invoiced - collected) * 100) / 100),
        collectionRate: invoiced > 0 ? Math.round((collected / invoiced) * 1000) / 10 : 0,
      },
      enrolmentByStage,
      feeCollectionTrend,
      classes: classRows.map((item) => ({
        id: item.id,
        name: item.name,
        stage: item.stage,
        students: item._count.enrolments,
        capacity: item.capacity,
        classTeacher: item.classTeacher ? fullName(item.classTeacher) : null,
      })),
      pendingResultAssessments: pendingGroups.length,
      recentActivity: recentLogs.map((log) => ({
        id: log.id,
        action: log.action,
        summary: log.summary,
        actor: log.actor ? fullName(log.actor) || log.actor.email : "System",
        createdAt: log.createdAt,
      })),
    });
  }),
);

router.use("/students", studentsRouter);
router.use("/", peopleRouter);
router.use("/", classesRouter);
router.use("/academics", academicsRouter);
router.use("/results", resultsRouter);
router.use("/attendance", attendanceRouter);
router.use("/fees", financeRouter);
router.use("/", communicationRouter);
router.use("/timetable", timetableRouter);
router.use("/", systemRouter);
router.use("/import", importRouter);

export default router;
