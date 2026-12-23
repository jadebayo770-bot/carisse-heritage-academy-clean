import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { requirePermission } from "../../lib/auth.js";
import { asyncHandler, conflict, notFound, unprocessable } from "../../lib/errors.js";
import {
  validate,
  idParam,
  optionalString,
  requiredString,
  dateOnlySchema,
  moneySchema,
} from "../../lib/validation.js";
import { paginationFrom, paginated } from "../../lib/pagination.js";
import { nextReference } from "../../lib/sequences.js";
import { audit } from "../../lib/audit.js";
import { formatDateOnly, toDateOnly, todayDateOnly } from "../../lib/time.js";
import { getActiveGradingSystem, getCurrentSession } from "../../lib/grading.js";
import { fullName } from "../../services/summaries.js";
import { notifyParentsOfClass, notifyParentsOfStudent } from "../../lib/notifications.js";

const router = Router();

const METHODS = ["CASH", "BANK_TRANSFER", "POS", "CHEQUE", "ONLINE"];

function invoiceStatus(total, paid) {
  if (paid >= total && total > 0) return "PAID";
  if (paid > 0) return "PARTIAL";
  return "UNPAID";
}

function serializeInvoice(invoice) {
  const completed = invoice.payments.filter((payment) => payment.status === "COMPLETED");
  const paid = completed.reduce((sum, payment) => sum + Number(payment.amount), 0);
  const total = Number(invoice.totalAmount);
  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    studentId: invoice.studentId,
    studentName: invoice.student ? fullName(invoice.student) : null,
    admissionNumber: invoice.student?.admissionNumber ?? null,
    termId: invoice.termId,
    termName: invoice.term?.name ?? null,
    sessionName: invoice.term?.session?.name ?? null,
    feeStructureId: invoice.feeStructureId,
    totalAmount: total,
    paidAmount: Math.round(paid * 100) / 100,
    balance: Math.max(0, Math.round((total - paid) * 100) / 100),
    status: invoiceStatus(total, paid),
    storedStatus: invoice.status,
    dueDate: formatDateOnly(invoice.dueDate),
    createdAt: invoice.createdAt,
  };
}

/* ------------------------------------------------------------ fee structures */

async function structureRows(structures) {
  return structures.map((structure) => {
    const invoices = structure.invoices ?? [];
    let paid = 0;
    let invoiced = 0;
    for (const invoice of invoices) {
      invoiced += Number(invoice.totalAmount);
      paid += invoice.payments.filter((payment) => payment.status === "COMPLETED").reduce((sum, payment) => sum + Number(payment.amount), 0);
    }
    return {
      id: structure.id,
      title: structure.title,
      termId: structure.termId,
      termName: structure.term?.name ?? null,
      sessionName: structure.term?.session?.name ?? null,
      classId: structure.classId,
      className: structure.class?.name ?? null,
      stage: structure.class?.stage ?? null,
      dueDate: formatDateOnly(structure.dueDate),
      notes: structure.notes,
      isActive: structure.isActive,
      createdAt: structure.createdAt,
      items: structure.items.map((item) => ({ id: item.id, name: item.name, amount: Number(item.amount) })),
      total: structure.items.reduce((sum, item) => sum + Number(item.amount), 0),
      invoices: invoices.length,
      invoiced: Math.round(invoiced * 100) / 100,
      collected: Math.round(paid * 100) / 100,
      outstanding: Math.max(0, Math.round((invoiced - paid) * 100) / 100),
    };
  });
}

const structureInclude = {
  term: { include: { session: true } },
  class: true,
  items: { orderBy: { id: "asc" } },
  invoices: { include: { payments: { where: { status: "COMPLETED" }, select: { amount: true } } } },
};

router.get(
  "/structures",
  requirePermission("fees.read"),
  asyncHandler(async (req, res) => {
    const where = req.query.termId ? { termId: Number.parseInt(req.query.termId, 10) || undefined } : {};
    const structures = await prisma.feeStructure.findMany({ where, include: structureInclude, orderBy: [{ createdAt: "desc" }] });
    res.json({ items: await structureRows(structures) });
  }),
);

const itemSchema = z.object({
  name: requiredString("Fee item name", 2, 80),
  amount: moneySchema.refine((value) => value > 0, "Amount must be greater than zero."),
});

const structureSchema = z.object({
  title: requiredString("Title", 2, 100),
  termId: idParam,
  classId: idParam,
  dueDate: z.union([z.literal(""), dateOnlySchema]).optional().nullable(),
  notes: optionalString(500),
  items: z.array(itemSchema).min(1, "Add at least one fee item.").max(30),
});

async function generateInvoicesForStructure(structure, studentIds, actorId) {
  const created = [];
  for (const studentId of studentIds) {
    const invoiceNumber = await nextReference("invoice", "INV", 5);
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber,
        studentId,
        termId: structure.termId,
        feeStructureId: structure.id,
        totalAmount: structure.items.reduce((sum, item) => sum + Number(item.amount), 0),
        status: "UNPAID",
        dueDate: structure.dueDate,
        createdById: actorId,
        items: { create: structure.items.map((item) => ({ description: item.name, amount: Number(item.amount) })) },
      },
      include: { student: true, term: { include: { session: true } }, feeStructure: true, payments: true },
    });
    created.push(invoice);
  }
  return created;
}

async function activeStudentIdsForClass(classId, sessionId) {
  const rows = await prisma.enrollment.findMany({
    where: { classId, sessionId, status: "ACTIVE", student: { status: "ACTIVE" } },
    select: { studentId: true },
    orderBy: { studentId: "asc" },
  });
  return rows.map((row) => row.studentId);
}

router.post(
  "/structures",
  requirePermission("fees.write"),
  asyncHandler(async (req, res) => {
    const body = validate(structureSchema, req.body);
    const [term, classroom] = await Promise.all([
      prisma.term.findUnique({ where: { id: body.termId }, include: { session: true } }),
      prisma.schoolClass.findUnique({ where: { id: body.classId } }),
    ]);
    if (!term) throw unprocessable("Choose a valid term.", { termId: "Term not found." });
    if (!classroom) throw unprocessable("Choose a valid class.", { classId: "Class not found." });
    const existing = await prisma.feeStructure.findUnique({ where: { termId_classId: { termId: body.termId, classId: body.classId } } });
    if (existing) throw conflict("A fee structure already exists for this class and term. Edit it instead.", "DUPLICATE_FEE_STRUCTURE");
    const structure = await prisma.feeStructure.create({
      data: {
        title: body.title,
        termId: body.termId,
        classId: body.classId,
        dueDate: body.dueDate ? toDateOnly(body.dueDate) : null,
        notes: body.notes,
        createdById: req.user.id,
        items: { create: body.items.map((item) => ({ name: item.name, amount: item.amount })) },
      },
      include: { items: true },
    });
    const studentIds = await activeStudentIdsForClass(body.classId, term.sessionId);
    const invoices = await generateInvoicesForStructure(structure, studentIds, req.user.id);
    if (studentIds.length > 0) {
      await notifyParentsOfClass(body.classId, {
        type: "INVOICE",
        title: "New school fee invoice",
        body: `${body.title} (${term.name}, ${term.session.name}) has been added to your child's account.`,
        link: "/portal/dashboard",
      });
    }
    await audit(req, "FEE_STRUCTURE_CREATED", {
      entityType: "FeeStructure",
      entityId: structure.id,
      summary: `Created fee structure "${structure.title}" for ${classroom.name} (${term.name}) and generated ${invoices.length} invoice(s)`,
      metadata: { total: structure.items.reduce((sum, item) => sum + Number(item.amount), 0), invoices: invoices.length },
    });
    const [row] = await structureRows([await prisma.feeStructure.findUnique({ where: { id: structure.id }, include: structureInclude })]);
    res.status(201).json({ message: `Fee schedule created and ${invoices.length} invoice(s) generated.`, item: row, invoicesCreated: invoices.length });
  }),
);

const structureUpdateSchema = structureSchema.partial();

router.patch(
  "/structures/:id",
  requirePermission("fees.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const body = validate(structureUpdateSchema, req.body);
    const existing = await prisma.feeStructure.findUnique({
      where: { id },
      include: { items: true, invoices: { include: { payments: { where: { status: "COMPLETED" } } } } },
    });
    if (!existing) throw notFound("Fee structure not found.");
    const hasPayments = existing.invoices.some((invoice) => invoice.payments.length > 0);
    if (body.items && hasPayments) {
      throw conflict("Payments have already been recorded against this schedule, so the fee items cannot be changed. Create a new schedule for any adjustment.", "FEE_STRUCTURE_HAS_PAYMENTS");
    }
    const updated = await prisma.$transaction(async (tx) => {
      if (body.items) {
        await tx.feeItem.deleteMany({ where: { feeStructureId: id } });
        await tx.feeItem.createMany({ data: body.items.map((item) => ({ feeStructureId: id, name: item.name, amount: item.amount })) });
        const newTotal = body.items.reduce((sum, item) => sum + item.amount, 0);
        for (const invoice of existing.invoices) {
          await tx.invoiceItem.deleteMany({ where: { invoiceId: invoice.id } });
          await tx.invoiceItem.createMany({ data: body.items.map((item) => ({ invoiceId: invoice.id, description: item.name, amount: item.amount })) });
          await tx.invoice.update({ where: { id: invoice.id }, data: { totalAmount: newTotal, status: "UNPAID" } });
        }
      }
      return tx.feeStructure.update({
        where: { id },
        data: {
          title: body.title ?? undefined,
          dueDate: body.dueDate === undefined ? undefined : body.dueDate ? toDateOnly(body.dueDate) : null,
          notes: body.notes === undefined ? undefined : body.notes,
          ...(body.dueDate !== undefined && existing.invoices.length
            ? {}
            : {}),
        },
      });
    });
    if (body.dueDate !== undefined) {
      await prisma.invoice.updateMany({ where: { feeStructureId: id }, data: { dueDate: body.dueDate ? toDateOnly(body.dueDate) : null } });
    }
    await audit(req, "FEE_STRUCTURE_UPDATED", {
      entityType: "FeeStructure",
      entityId: id,
      summary: `Updated fee structure "${updated.title}"`,
    });
    const [row] = await structureRows([await prisma.feeStructure.findUnique({ where: { id }, include: structureInclude })]);
    res.json({ message: "Fee schedule updated.", item: row });
  }),
);

router.delete(
  "/structures/:id",
  requirePermission("fees.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const structure = await prisma.feeStructure.findUnique({
      where: { id },
      include: { invoices: { include: { payments: { where: { status: "COMPLETED" } } } }, class: true, term: true },
    });
    if (!structure) throw notFound("Fee structure not found.");
    if (structure.invoices.some((invoice) => invoice.payments.length > 0 || invoice.payments.length > 0)) {
      throw conflict("Payments exist for invoices on this schedule; it cannot be deleted.", "FEE_STRUCTURE_HAS_PAYMENTS");
    }
    const paymentCount = await prisma.payment.count({ where: { invoice: { feeStructureId: id } } });
    if (paymentCount > 0) {
      throw conflict("Payments exist for invoices on this schedule; it cannot be deleted.", "FEE_STRUCTURE_HAS_PAYMENTS");
    }
    await prisma.$transaction([
      prisma.invoice.deleteMany({ where: { feeStructureId: id } }),
      prisma.feeStructure.delete({ where: { id } }),
    ]);
    await audit(req, "FEE_STRUCTURE_DELETED", {
      entityType: "FeeStructure",
      entityId: id,
      summary: `Deleted fee structure "${structure.title}" for ${structure.class?.name ?? "class"}`,
    });
    res.json({ message: "Fee schedule and its unpaid invoices were deleted.", ok: true });
  }),
);

router.post(
  "/structures/:id/invoices",
  requirePermission("fees.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const structure = await prisma.feeStructure.findUnique({
      where: { id },
      include: { items: true, term: true, class: true, invoices: { select: { studentId: true } } },
    });
    if (!structure) throw notFound("Fee structure not found.");
    const active = await activeStudentIdsForClass(structure.classId, structure.term.sessionId);
    const already = new Set(structure.invoices.map((invoice) => invoice.studentId));
    const missing = active.filter((studentId) => !already.has(studentId));
    const created = await generateInvoicesForStructure(structure, missing, req.user.id);
    if (created.length > 0) {
      await notifyParentsOfClass(structure.classId, {
        type: "INVOICE",
        title: "New school fee invoice",
        body: `${structure.title} (${structure.term.name}) has been added to your child's account.`,
        link: "/portal/dashboard",
      });
    }
    await audit(req, "INVOICES_GENERATED", {
      entityType: "FeeStructure",
      entityId: id,
      summary: `Generated ${created.length} missing invoice(s) for "${structure.title}" (${structure.class.name})`,
    });
    res.json({
      message: created.length ? `${created.length} invoice(s) generated.` : "Every active student in this class already has an invoice.",
      invoicesCreated: created.length,
    });
  }),
);

/* ------------------------------------------------------------ invoices */

const invoiceInclude = {
  student: true,
  term: { include: { session: true } },
  feeStructure: true,
  items: true,
  payments: { include: { receipt: true, recordedBy: true }, orderBy: { paidAt: "desc" } },
};

router.get(
  "/invoices",
  requirePermission("fees.read"),
  asyncHandler(async (req, res) => {
    const { page, pageSize, skip, take } = paginationFrom(req.query, 10);
    const search = String(req.query.search ?? "").trim();
    const classId = Number.parseInt(req.query.classId ?? "", 10) || null;
    const termId = Number.parseInt(req.query.termId ?? "", 10) || null;
    const status = ["UNPAID", "PARTIAL", "PAID"].includes(String(req.query.status ?? "")) ? String(req.query.status) : null;
    const session = await getCurrentSession();
    const where = {};
    if (termId) where.termId = termId;
    if (search) {
      where.OR = [
        { invoiceNumber: { contains: search, mode: "insensitive" } },
        { student: { firstName: { contains: search, mode: "insensitive" } } },
        { student: { lastName: { contains: search, mode: "insensitive" } } },
        { student: { admissionNumber: { contains: search, mode: "insensitive" } } },
      ];
    }
    if (classId || session) {
      where.student = {
        ...(where.student ?? {}),
        ...(classId || session
          ? { enrolments: { some: { ...(session ? { sessionId: session.id } : {}), ...(classId ? { classId } : {}), status: "ACTIVE" } } }
          : {}),
      };
    }
    let rows = await prisma.invoice.findMany({ where, include: invoiceInclude, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    let items = rows.map(serializeInvoice);
    if (status) items = items.filter((item) => item.status === status);
    // Keep stored statuses in step with recorded payments.
    for (const row of rows) {
      const mapped = serializeInvoice(row);
      if (row.status !== "CANCELLED" && mapped.status !== row.status) {
        prisma.invoice.update({ where: { id: row.id }, data: { status: mapped.status } }).catch(() => {});
      }
    }
    res.json(paginated(items.slice(skip, skip + take), items.length, { page, pageSize }));
  }),
);

router.get(
  "/invoices/:id",
  requirePermission("fees.read"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: { ...invoiceInclude, payments: { include: { receipt: true, recordedBy: true }, orderBy: { paidAt: "desc" } } },
    });
    if (!invoice) throw notFound("Invoice not found.");
    res.json({
      invoice: {
        ...serializeInvoice(invoice),
        notes: invoice.feeStructure?.notes ?? null,
        items: invoice.items.map((item) => ({ id: item.id, description: item.description, amount: Number(item.amount) })),
        payments: invoice.payments.map((payment) => ({
          id: payment.id,
          paymentNumber: payment.paymentNumber,
          amount: Number(payment.amount),
          method: payment.method,
          reference: payment.reference,
          paidAt: formatDateOnly(payment.paidAt),
          status: payment.status,
          reversalReason: payment.reversalReason,
          notes: payment.notes,
          recordedBy: payment.recordedBy ? fullName(payment.recordedBy) || payment.recordedBy.email : null,
          receiptId: payment.receipt?.id ?? null,
          receiptNumber: payment.receipt?.receiptNumber ?? null,
        })),
      },
    });
  }),
);

const customInvoiceSchema = z.object({
  studentId: idParam,
  termId: idParam,
  dueDate: z.union([z.literal(""), dateOnlySchema]).optional().nullable(),
  notes: optionalString(500),
  items: z.array(itemSchema).min(1, "Add at least one invoice item.").max(30),
});

router.post(
  "/invoices",
  requirePermission("fees.write"),
  asyncHandler(async (req, res) => {
    const body = validate(customInvoiceSchema, req.body);
    const [student, term] = await Promise.all([
      prisma.student.findUnique({ where: { id: body.studentId } }),
      prisma.term.findUnique({ where: { id: body.termId } }),
    ]);
    if (!student) throw unprocessable("Choose a valid student.", { studentId: "Student not found." });
    if (!term) throw unprocessable("Choose a valid term.", { termId: "Term not found." });
    const invoiceNumber = await nextReference("invoice", "INV", 5);
    const total = body.items.reduce((sum, item) => sum + item.amount, 0);
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber,
        studentId: body.studentId,
        termId: body.termId,
        totalAmount: total,
        status: "UNPAID",
        dueDate: body.dueDate ? toDateOnly(body.dueDate) : null,
        createdById: req.user.id,
        items: { create: body.items.map((item) => ({ description: item.name, amount: item.amount })) },
      },
      include: invoiceInclude,
    });
    await notifyParentsOfStudent(body.studentId, {
      type: "INVOICE",
      title: "New school fee invoice",
      body: `A new invoice (${invoice.invoiceNumber}) for ${term.name} has been added to your child's account.`,
      link: "/portal/dashboard",
    });
    await audit(req, "INVOICE_CREATED", {
      entityType: "Invoice",
      entityId: invoice.id,
      summary: `Created invoice ${invoice.invoiceNumber} for ${fullName(student)} (${total})`,
    });
    res.status(201).json({ message: "Invoice created.", invoice: serializeInvoice(invoice) });
  }),
);

/* ------------------------------------------------------------ payments & receipts */

function receiptPayload({ receipt, payment, student, term }) {
  return {
    id: receipt.id,
    receiptNumber: receipt.receiptNumber,
    issuedAt: receipt.issuedAt,
    paymentStatus: payment.status,
    reversalReason: payment.reversalReason,
    paymentNumber: payment.paymentNumber,
    amount: Number(payment.amount),
    method: payment.method,
    reference: payment.reference,
    paidAt: formatDateOnly(payment.paidAt),
    notes: payment.notes,
    invoiceNumber: payment.invoice?.invoiceNumber ?? null,
    invoiceTotal: payment.invoice ? Number(payment.invoice.totalAmount) : null,
    termName: term?.name ?? null,
    sessionName: term?.session?.name ?? null,
    studentName: fullName(student),
    admissionNumber: student.admissionNumber,
  };
}

export async function receiptForPayment(paymentId) {
  const receipt = await prisma.receipt.findUnique({
    where: { paymentId },
    include: {
      payment: { include: { invoice: { include: { term: { include: { session: true } } } } } },
      student: true,
    },
  });
  if (!receipt) return null;
  return receiptPayload({ receipt, payment: receipt.payment, student: receipt.student, term: receipt.payment.invoice?.term });
}

router.get(
  "/receipts/:id",
  requirePermission("fees.read"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const receipt = await prisma.receipt.findUnique({
      where: { id },
      include: {
        payment: { include: { invoice: { include: { term: { include: { session: true } } } } } },
        student: true,
      },
    });
    if (!receipt) throw notFound("Receipt not found.");
    res.json({ receipt: receiptPayload({ receipt, payment: receipt.payment, student: receipt.student, term: receipt.payment.invoice?.term }) });
  }),
);

const paymentSchema = z.object({
  invoiceId: idParam,
  amount: z.coerce.number().finite("Enter a valid amount.").positive("Payment amount must be greater than zero."),
  method: z.enum(METHODS, { error: "Choose a payment method." }),
  reference: optionalString(120),
  paidAt: dateOnlySchema.optional(),
  notes: optionalString(500),
});

router.post(
  "/payments",
  requirePermission("payments.write"),
  asyncHandler(async (req, res) => {
    const body = validate(paymentSchema, req.body);
    const invoice = await prisma.invoice.findUnique({
      where: { id: body.invoiceId },
      include: { payments: { where: { status: "COMPLETED" } }, student: true, term: { include: { session: true } } },
    });
    if (!invoice) throw notFound("Invoice not found.");
    if (invoice.status === "CANCELLED") throw conflict("This invoice was cancelled and cannot receive payments.");
    const paid = invoice.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
    const balance = Math.max(0, Math.round((Number(invoice.totalAmount) - paid) * 100) / 100);
    if (balance <= 0) throw conflict("This invoice is already fully paid.");
    const amount = Math.round(body.amount * 100) / 100;
    if (amount > balance) {
      throw unprocessable(`The payment cannot exceed the outstanding balance of ${balance.toLocaleString("en-NG")}.`, { amount: `Enter an amount up to ${balance}.` });
    }
    const paidAt = body.paidAt ? toDateOnly(body.paidAt) : todayDateOnly();
    if (paidAt.getTime() > todayDateOnly().getTime()) throw unprocessable("Payment date cannot be in the future.", { paidAt: "Choose today or an earlier date." });
    const paymentNumber = await nextReference("payment", "PAY", 5);
    const receiptNumber = await nextReference("receipt", "RCT", 5);
    const nextStatus = invoiceStatus(Number(invoice.totalAmount), paid + amount);
    const payment = await prisma.$transaction(async (tx) => {
      const created = await tx.payment.create({
        data: {
          paymentNumber,
          invoiceId: invoice.id,
          studentId: invoice.studentId,
          amount,
          method: body.method,
          reference: body.reference,
          paidAt,
          notes: body.notes,
          recordedById: req.user.id,
          receipt: { create: { receiptNumber, studentId: invoice.studentId, issuedById: req.user.id } },
        },
        include: { receipt: true },
      });
      await tx.invoice.update({ where: { id: invoice.id }, data: { status: nextStatus } });
      return created;
    });
    await notifyParentsOfStudent(invoice.studentId, {
      type: "PAYMENT",
      title: "Payment received",
      body: `A payment of ${amount.toLocaleString("en-NG")} was recorded for ${invoice.student.firstName}. Receipt ${receiptNumber}.`,
      link: "/portal/dashboard",
    });
    await audit(req, "PAYMENT_RECORDED", {
      entityType: "Payment",
      entityId: payment.id,
      summary: `Recorded payment ${paymentNumber} of ${amount.toLocaleString("en-NG")} for ${fullName(invoice.student)} (invoice ${invoice.invoiceNumber}); receipt ${receiptNumber}`,
      metadata: { invoiceId: invoice.id, amount, method: body.method },
    });
    res.status(201).json({
      message: `Payment recorded. Receipt ${receiptNumber} issued.`,
      payment: {
        id: payment.id,
        paymentNumber,
        amount,
        method: payment.method,
        paidAt: formatDateOnly(paidAt),
        receiptId: payment.receipt.id,
        receiptNumber,
      },
      invoice: { id: invoice.id, invoiceNumber: invoice.invoiceNumber, balance: Math.round((balance - amount) * 100) / 100, status: nextStatus },
      receipt: await receiptForPayment(payment.id),
    });
  }),
);

const reverseSchema = z.object({ reason: requiredString("Reason", 3, 300) });

router.post(
  "/payments/:id/reverse",
  requirePermission("payments.reverse"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const { reason } = validate(reverseSchema, req.body);
    const payment = await prisma.payment.findUnique({ where: { id }, include: { invoice: { include: { payments: { where: { status: "COMPLETED" } } } }, student: true, receipt: true } });
    if (!payment) throw notFound("Payment not found.");
    if (payment.status === "REVERSED") throw conflict("This payment has already been reversed.");
    const remaining = payment.invoice.payments.filter((entry) => entry.id !== id).reduce((sum, entry) => sum + Number(entry.amount), 0);
    const nextStatus = invoiceStatus(Number(payment.invoice.totalAmount), remaining);
    await prisma.$transaction([
      prisma.payment.update({ where: { id }, data: { status: "REVERSED", reversalReason: reason } }),
      prisma.invoice.update({ where: { id: payment.invoiceId }, data: { status: nextStatus } }),
    ]);
    await audit(req, "PAYMENT_REVERSED", {
      entityType: "Payment",
      entityId: id,
      summary: `Reversed payment ${payment.paymentNumber} for ${fullName(payment.student)}: ${reason}`,
      metadata: { amount: Number(payment.amount), invoiceId: payment.invoiceId },
    });
    res.json({ message: "Payment reversed and invoice balance updated.", invoice: { id: payment.invoiceId, balance: Math.max(0, Number(payment.invoice.totalAmount) - remaining), status: nextStatus } });
  }),
);

router.get(
  "/payments",
  requirePermission("fees.read"),
  asyncHandler(async (req, res) => {
    const { page, pageSize, skip, take } = paginationFrom(req.query, 10);
    const search = String(req.query.search ?? "").trim();
    const method = METHODS.includes(String(req.query.method ?? "")) ? String(req.query.method) : null;
    const where = {};
    if (method) where.method = method;
    if (search) {
      where.OR = [
        { paymentNumber: { contains: search, mode: "insensitive" } },
        { reference: { contains: search, mode: "insensitive" } },
        { receipt: { receiptNumber: { contains: search, mode: "insensitive" } } },
        { student: { firstName: { contains: search, mode: "insensitive" } } },
        { student: { lastName: { contains: search, mode: "insensitive" } } },
        { student: { admissionNumber: { contains: search, mode: "insensitive" } } },
      ];
    }
    const [total, payments] = await Promise.all([
      prisma.payment.count({ where }),
      prisma.payment.findMany({
        where,
        include: { student: true, invoice: true, receipt: true, recordedBy: true },
        orderBy: [{ paidAt: "desc" }, { id: "desc" }],
        skip,
        take,
      }),
    ]);
    res.json(
      paginated(
        payments.map((payment) => ({
          id: payment.id,
          paymentNumber: payment.paymentNumber,
          receiptId: payment.receipt?.id ?? null,
          receiptNumber: payment.receipt?.receiptNumber ?? null,
          studentId: payment.studentId,
          studentName: fullName(payment.student),
          admissionNumber: payment.student.admissionNumber,
          invoiceId: payment.invoiceId,
          invoiceNumber: payment.invoice.invoiceNumber,
          amount: Number(payment.amount),
          method: payment.method,
          reference: payment.reference,
          paidAt: formatDateOnly(payment.paidAt),
          status: payment.status,
          reversalReason: payment.reversalReason,
          notes: payment.notes,
          recordedBy: payment.recordedBy ? fullName(payment.recordedBy) || payment.recordedBy.email : null,
        })),
        total,
        { page, pageSize },
      ),
    );
  }),
);

router.get(
  "/summary",
  requirePermission("fees.read"),
  asyncHandler(async (req, res) => {
    const session = await getCurrentSession();
    const invoices = await prisma.invoice.findMany({
      where: { status: { not: "CANCELLED" } },
      include: {
        payments: { where: { status: "COMPLETED" }, select: { amount: true } },
        student: { include: { enrolments: session ? { where: { sessionId: session.id, status: "ACTIVE" }, include: { class: true } } : { where: { status: "ACTIVE" }, include: { class: true } } } },
      },
    });
    let invoiced = 0;
    let collected = 0;
    const statusCounts = { PAID: 0, PARTIAL: 0, UNPAID: 0 };
    const byClass = new Map();
    for (const invoice of invoices) {
      const total = Number(invoice.totalAmount);
      const paid = invoice.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
      invoiced += total;
      collected += paid;
      const status = invoiceStatus(total, paid);
      statusCounts[status] += 1;
      const placement = invoice.student.enrolments[0];
      const key = placement?.class?.id ?? 0;
      const row = byClass.get(key) ?? { classId: key || null, className: placement?.class?.name ?? "Unassigned", invoiced: 0, collected: 0, outstanding: 0 };
      row.invoiced += total;
      row.collected += paid;
      row.outstanding += Math.max(0, total - paid);
      byClass.set(key, row);
    }
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
    const [paymentsThisMonth, recent] = await Promise.all([
      prisma.payment.aggregate({ where: { status: "COMPLETED", paidAt: { gte: monthStart } }, _sum: { amount: true }, _count: { _all: true } }),
      prisma.payment.findMany({
        where: { status: "COMPLETED" },
        include: { student: true, receipt: true },
        orderBy: [{ paidAt: "desc" }, { id: "desc" }],
        take: 5,
      }),
    ]);
    res.json({
      invoiced: Math.round(invoiced * 100) / 100,
      collected: Math.round(collected * 100) / 100,
      outstanding: Math.max(0, Math.round((invoiced - collected) * 100) / 100),
      collectionRate: invoiced > 0 ? Math.round((collected / invoiced) * 1000) / 10 : 0,
      invoiceCount: invoices.length,
      statusCounts,
      paymentsThisMonth: { total: Number(paymentsThisMonth._sum.amount ?? 0), count: paymentsThisMonth._count._all },
      byClass: [...byClass.values()].sort((a, b) => a.className.localeCompare(b.className)),
      recentPayments: recent.map((payment) => ({
        id: payment.id,
        receiptNumber: payment.receipt?.receiptNumber ?? null,
        studentName: fullName(payment.student),
        amount: Number(payment.amount),
        method: payment.method,
        paidAt: formatDateOnly(payment.paidAt),
      })),
    });
  }),
);

export default router;
