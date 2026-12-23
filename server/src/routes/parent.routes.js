import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth, requirePermission, requireRole } from "../lib/auth.js";
import { asyncHandler, forbidden, notFound } from "../lib/errors.js";
import { formatDateOnly, monthRange, todayDateOnly } from "../lib/time.js";
import { validate, idParam } from "../lib/validation.js";
import { z } from "zod";
import {
  announcementList,
  assignmentsForStudents,
  attendanceStatsForStudents,
  currentClassByStudent,
  eventList,
  feeStatsForStudents,
  fullName,
  initialsOf,
  publishedResultsForStudent,
  publishedTermsForStudent,
  round1,
} from "../services/summaries.js";
import { getCurrentSession, getCurrentTerm } from "../lib/grading.js";
import { paginationFrom } from "../lib/pagination.js";

const router = Router();
router.use(requireAuth, requireRole("PARENT"), requirePermission("portal.parent"));

function parentIdOf(req) {
  if (!req.user.parent?.id) throw forbidden("No parent profile is linked to this account.");
  return req.user.parent.id;
}

async function childrenOf(parentId) {
  const links = await prisma.parentStudent.findMany({
    where: { parentId },
    include: { student: true },
    orderBy: [{ isPrimary: "desc" }, { id: "asc" }],
  });
  return links.map((link) => ({ ...link.student, relationship: link.relationship || "Guardian", isPrimary: link.isPrimary }));
}

/** Verifies the signed-in parent is linked to the student; returns the student. */
async function childOrThrow(req, studentId) {
  const parentId = parentIdOf(req);
  const link = await prisma.parentStudent.findFirst({
    where: { parentId, studentId },
    include: { student: true },
  });
  if (!link) throw notFound("Student record not found.");
  return link.student;
}

async function childSummaries(children, termId = null) {
  const ids = children.map((child) => child.id);
  const [classMap, attendance, fees, session] = await Promise.all([
    currentClassByStudent(ids),
    attendanceStatsForStudents(ids),
    feeStatsForStudents(ids, { termId }),
    getCurrentSession(),
  ]);
  const summaries = [];
  for (const child of children) {
    const placement = classMap.get(child.id) ?? null;
    const attendanceStats = attendance.get(child.id) ?? { present: 0, absent: 0, late: 0, excused: 0, total: 0, rate: null };
    const feeStats = fees.get(child.id) ?? { invoiced: 0, paid: 0, outstanding: 0, status: "NO_INVOICE" };
    let results = null;
    if (termId) {
      const published = await publishedResultsForStudent(child.id, termId);
      results = { average: published.average, bestGrade: published.bestGrade, subjectCount: published.subjectCount };
    } else {
      const terms = await publishedTermsForStudent(child.id);
      const latest = terms[0] ?? null;
      const published = latest ? await publishedResultsForStudent(child.id, latest.id) : null;
      results = {
        average: published?.average ?? null,
        bestGrade: published?.bestGrade ?? null,
        subjectCount: published?.subjectCount ?? 0,
        termName: latest ? latest.name : null,
      };
    }
    summaries.push({
      id: child.id,
      firstName: child.firstName,
      lastName: child.lastName,
      name: fullName(child),
      initials: initialsOf(child),
      admissionNumber: child.admissionNumber,
      gender: child.gender,
      dateOfBirth: formatDateOnly(child.dateOfBirth),
      status: child.status,
      relationship: child.relationship,
      className: placement?.class?.name ?? null,
      stage: placement?.class?.stage ?? null,
      classId: placement?.class?.id ?? null,
      classTeacher: placement?.class?.classTeacher ? fullName(placement.class.classTeacher) : null,
      sessionName: session?.name ?? null,
      attendance: attendanceStats,
      fees: feeStats,
      results,
    });
  }
  return summaries;
}

router.get(
  "/overview",
  asyncHandler(async (req, res) => {
    const parentId = parentIdOf(req);
    const children = await childrenOf(parentId);
    const term = await getCurrentTerm();
    const [summaries, announcements, events] = await Promise.all([
      childSummaries(children, term?.id ?? null),
      announcementList("PARENTS", { limit: 3 }),
      eventList("PARENTS", { upcomingOnly: true }),
    ]);
    const classMap = await currentClassByStudent(children.map((child) => child.id));
    const studentPlacements = children.map((child) => ({
      id: child.id,
      name: fullName(child),
      classId: classMap.get(child.id)?.class?.id ?? null,
    }));
    const assignments = await assignmentsForStudents(studentPlacements);
    const openAssignments = assignments.filter((item) => !["Graded", "Submitted"].includes(item.status));
    const withAttendance = summaries.filter((child) => child.attendance.rate != null);
    const averageAttendance = withAttendance.length
      ? round1(withAttendance.reduce((sum, child) => sum + child.attendance.rate, 0) / withAttendance.length)
      : null;
    res.json({
      parent: {
        firstName: req.user.parent?.firstName ?? req.user.firstName,
        lastName: req.user.parent?.lastName ?? req.user.lastName,
        email: req.user.email,
        phone: req.user.parent?.phone ?? null,
      },
      currentTerm: term ? { id: term.id, name: term.name, sessionName: term.session.name } : null,
      children: summaries,
      totals: {
        children: summaries.length,
        averageAttendance,
        outstandingFees: summaries.reduce((sum, child) => sum + child.fees.outstanding, 0),
        invoicedFees: summaries.reduce((sum, child) => sum + child.fees.invoiced, 0),
        assignmentsDue: openAssignments.filter((item) => ["Due soon", "Overdue"].includes(item.status)).length,
      },
      upcomingAssignments: openAssignments.slice(0, 5),
      announcements,
      events: events.slice(0, 4),
    });
  }),
);

router.get(
  "/children",
  asyncHandler(async (req, res) => {
    const parentId = parentIdOf(req);
    const children = await childrenOf(parentId);
    const term = await getCurrentTerm();
    const summaries = await childSummaries(children, term?.id ?? null);
    res.json({ items: summaries, currentTerm: term ? { id: term.id, name: term.name, sessionName: term.session.name } : null });
  }),
);

router.get(
  "/children/:id",
  asyncHandler(async (req, res) => {
    const studentId = validate(idParam, req.params.id);
    const child = await childOrThrow(req, studentId);
    const terms = await publishedTermsForStudent(child.id);
    const latest = terms[0] ?? null;
    const termId = latest?.id ?? null;
    const [summary] = await childSummaries([{ ...child, relationship: null }], termId);
    const links = await prisma.parentStudent.findMany({
      where: { studentId: child.id },
      include: { parent: true },
      orderBy: { isPrimary: "desc" },
    });
    res.json({
      child: summary,
      guardians: links.map((link) => ({
        id: link.parent.id,
        name: fullName(link.parent),
        relationship: link.relationship || "Guardian",
        email: link.parent.email,
        phone: link.parent.phone,
        isPrimary: link.isPrimary,
      })),
      publishedTerms: terms,
    });
  }),
);

router.get(
  "/children/:id/attendance",
  asyncHandler(async (req, res) => {
    const studentId = validate(idParam, req.params.id);
    const child = await childOrThrow(req, studentId);
    const month = req.query.month || null;
    if (month && !monthRange(month)) throw notFound("Choose a valid month.");
    const today = todayDateOnly();
    const where = { studentId: child.id };
    if (month) {
      const range = monthRange(month);
      where.date = { gte: range.start, lt: range.end };
    }
    const records = await prisma.attendance.findMany({ where, orderBy: { date: "desc" } });
    const allGroups = await prisma.attendance.groupBy({
      by: ["status"],
      where: { studentId: child.id },
      _count: { _all: true },
    });
    const totals = { present: 0, absent: 0, late: 0, excused: 0, total: 0 };
    for (const group of allGroups) {
      totals[group.status.toLowerCase()] = group._count._all;
      totals.total += group._count._all;
    }
    const monthStats = await attendanceStatsForStudents([child.id], month ? { from: monthRange(month).start, to: new Date(monthRange(month).end.getTime() - 1) } : {});
    // Monthly summaries for the last 12 months that have records.
    const monthKeys = new Set(records.map((record) => formatDateOnly(record.date).slice(0, 7)));
    const all = await prisma.attendance.findMany({ where: { studentId: child.id }, select: { date: true, status: true } });
    for (const row of all) monthKeys.add(formatDateOnly(row.date).slice(0, 7));
    const months = [...monthKeys]
      .sort()
      .reverse()
      .map((key) => {
        const rows = all.filter((row) => formatDateOnly(row.date).startsWith(key));
        const counts = { present: 0, absent: 0, late: 0, excused: 0, total: rows.length };
        for (const row of rows) counts[row.status.toLowerCase()] += 1;
        const rate = counts.total ? Math.round(((counts.present + counts.late) / counts.total) * 1000) / 10 : null;
        return { month: key, label: new Date(`${key}-01T00:00:00Z`).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }), ...counts, rate };
      });
    res.json({
      student: { id: child.id, name: fullName(child), admissionNumber: child.admissionNumber },
      month,
      today: formatDateOnly(today),
      total: { ...totals, rate: totals.total ? Math.round(((totals.present + totals.late) / totals.total) * 1000) / 10 : null },
      monthStats: monthStats.get(child.id) ?? { present: 0, absent: 0, late: 0, excused: 0, total: 0, rate: null },
      months,
      records: records.map((record) => ({
        id: record.id,
        date: formatDateOnly(record.date),
        status: record.status,
        note: record.note,
      })),
    });
  }),
);

router.get(
  "/children/:id/results",
  asyncHandler(async (req, res) => {
    const studentId = validate(idParam, req.params.id);
    const child = await childOrThrow(req, studentId);
    const terms = await publishedTermsForStudent(child.id);
    let termId = req.query.termId ? validate(idParam, req.query.termId) : terms[0]?.id ?? null;
    if (!termId) {
      return res.json({
        student: { id: child.id, name: fullName(child), admissionNumber: child.admissionNumber },
        terms: [],
        term: null,
        results: [],
        average: null,
        bestGrade: null,
        subjectCount: 0,
        className: null,
      });
    }
    // Only published terms are visible to parents.
    if (!terms.some((term) => term.id === termId)) {
      const visible = terms.length > 0;
      if (visible) throw notFound("Results for that term are not available.");
      return res.json({ student: { id: child.id, name: fullName(child), admissionNumber: child.admissionNumber }, terms: [], term: null, results: [], average: null, bestGrade: null, subjectCount: 0, className: null });
    }
    const published = await publishedResultsForStudent(child.id, termId);
    const classMap = await currentClassByStudent([child.id]);
    res.json({
      student: { id: child.id, name: fullName(child), admissionNumber: child.admissionNumber },
      className: classMap.get(child.id)?.class?.name ?? published.results[0]?.className ?? null,
      terms,
      term: published.term,
      results: published.results,
      average: published.average,
      bestGrade: published.bestGrade,
      subjectCount: published.subjectCount,
    });
  }),
);

router.get(
  "/children/:id/fees",
  asyncHandler(async (req, res) => {
    const studentId = validate(idParam, req.params.id);
    const child = await childOrThrow(req, studentId);
    const invoices = await prisma.invoice.findMany({
      where: { studentId: child.id, status: { not: "CANCELLED" } },
      include: {
        items: true,
        term: { include: { session: true } },
        payments: { include: { receipt: true }, orderBy: { paidAt: "desc" } },
      },
      orderBy: [{ term: { session: { startDate: "desc" } } }, { id: "desc" }],
    });
    const classMap = await currentClassByStudent([child.id]);
    let invoiced = 0;
    let paid = 0;
    const mapped = invoices.map((invoice) => {
      const completed = invoice.payments.filter((payment) => payment.status === "COMPLETED");
      const paidAmount = completed.reduce((sum, payment) => sum + Number(payment.amount), 0);
      const balance = Math.max(0, Math.round((Number(invoice.totalAmount) - paidAmount) * 100) / 100);
      invoiced += Number(invoice.totalAmount);
      paid += paidAmount;
      return {
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        title: invoice.term ? `${invoice.term.name} fees · ${invoice.term.session.name}` : "School fees",
        termId: invoice.termId,
        termName: invoice.term?.name ?? null,
        sessionName: invoice.term?.session?.name ?? null,
        totalAmount: Number(invoice.totalAmount),
        paidAmount,
        balance,
        status: balance <= 0 ? "PAID" : paidAmount > 0 ? "PARTIAL" : "UNPAID",
        dueDate: formatDateOnly(invoice.dueDate),
        createdAt: invoice.createdAt,
        items: invoice.items.map((item) => ({ id: item.id, description: item.description, amount: Number(item.amount) })),
        payments: invoice.payments.map((payment) => ({
          id: payment.id,
          paymentNumber: payment.paymentNumber,
          amount: Number(payment.amount),
          method: payment.method,
          reference: payment.reference,
          paidAt: formatDateOnly(payment.paidAt),
          status: payment.status,
          notes: payment.notes,
          receiptId: payment.receipt?.id ?? null,
          receiptNumber: payment.receipt?.receiptNumber ?? null,
          issuedAt: payment.receipt?.issuedAt ?? null,
        })),
      };
    });
    res.json({
      student: {
        id: child.id,
        name: fullName(child),
        admissionNumber: child.admissionNumber,
        className: classMap.get(child.id)?.class?.name ?? null,
      },
      summary: {
        invoiced: Math.round(invoiced * 100) / 100,
        paid: Math.round(paid * 100) / 100,
        outstanding: Math.max(0, Math.round((invoiced - paid) * 100) / 100),
      },
      invoices: mapped,
    });
  }),
);

router.get(
  "/children/:id/assignments",
  asyncHandler(async (req, res) => {
    const studentId = validate(idParam, req.params.id);
    const child = await childOrThrow(req, studentId);
    const classMap = await currentClassByStudent([child.id]);
    const classId = classMap.get(child.id)?.class?.id ?? null;
    const rows = await assignmentsForStudents([{ id: child.id, name: fullName(child), classId }]);
    res.json({
      student: { id: child.id, name: fullName(child), admissionNumber: child.admissionNumber, className: classMap.get(child.id)?.class?.name ?? null },
      items: rows,
    });
  }),
);

router.get(
  "/announcements",
  asyncHandler(async (req, res) => {
    const { page, pageSize, skip, take } = paginationFrom(req.query, 10);
    const all = await announcementList("PARENTS");
    res.json({
      items: all.slice(skip, skip + take),
      pagination: { page, pageSize, total: all.length, totalPages: Math.max(1, Math.ceil(all.length / pageSize)) },
    });
  }),
);

router.get(
  "/events",
  asyncHandler(async (req, res) => {
    const items = await eventList("PARENTS");
    res.json({ items, upcoming: items.filter((item) => item.upcoming) });
  }),
);

router.get(
  "/receipts/:id",
  asyncHandler(async (req, res) => {
    const receiptId = validate(idParam, req.params.id);
    const parentId = parentIdOf(req);
    const receipt = await prisma.receipt.findUnique({
      where: { id: receiptId },
      include: {
        payment: { include: { invoice: { include: { term: { include: { session: true } } } } } },
        student: true,
        issuedBy: true,
      },
    });
    if (!receipt) throw notFound("Receipt not found.");
    const link = await prisma.parentStudent.findFirst({
      where: { parentId, studentId: receipt.studentId },
      select: { id: true },
    });
    if (!link) throw notFound("Receipt not found.");
    res.json({
      receipt: {
        id: receipt.id,
        receiptNumber: receipt.receiptNumber,
        issuedAt: receipt.issuedAt,
        studentName: fullName(receipt.student),
        admissionNumber: receipt.student.admissionNumber,
        amount: Number(receipt.payment.amount),
        method: receipt.payment.method,
        reference: receipt.payment.reference,
        paidAt: formatDateOnly(receipt.payment.paidAt),
        paymentStatus: receipt.payment.status,
        invoiceNumber: receipt.payment.invoice.invoiceNumber,
        termName: receipt.payment.invoice.term?.name ?? null,
        sessionName: receipt.payment.invoice.term?.session?.name ?? null,
        issuedBy: receipt.issuedBy ? fullName(receipt.issuedBy) : "School Office",
      },
    });
  }),
);

export default router;
