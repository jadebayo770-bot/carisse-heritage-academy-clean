import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { requirePermission } from "../../lib/auth.js";
import { asyncHandler, conflict, notFound, unprocessable } from "../../lib/errors.js";
import {
  validate,
  idParam,
  dateOnlySchema,
  emailSchema,
  optionalString,
  phoneSchema,
  genderSchema,
  requiredString,
} from "../../lib/validation.js";
import { paginationFrom, paginated } from "../../lib/pagination.js";
import { formatDateOnly, toDateOnly, todayDateOnly } from "../../lib/time.js";
import { nextReference } from "../../lib/sequences.js";
import { audit, changedFields } from "../../lib/audit.js";
import { getCurrentSession, getCurrentTerm } from "../../lib/grading.js";
import { attendanceStatsForStudents, feeStatsForStudents, fullName, initialsOf } from "../../services/summaries.js";

const router = Router();
const STATUSES = ["ACTIVE", "TRANSFERRED", "WITHDRAWN", "GRADUATED", "SUSPENDED"];

function serializeStudent(student) {
  return {
    id: student.id,
    admissionNumber: student.admissionNumber,
    firstName: student.firstName,
    lastName: student.lastName,
    middleName: student.middleName,
    name: fullName(student),
    initials: initialsOf(student),
    gender: student.gender,
    dateOfBirth: formatDateOnly(student.dateOfBirth),
    address: student.address,
    phone: student.phone,
    email: student.email,
    status: student.status,
    admittedAt: formatDateOnly(student.admittedAt),
  };
}

async function studentPlacement(student, sessionId) {
  const session = sessionId ? await prisma.academicSession.findUnique({ where: { id: sessionId } }) : await getCurrentSession();
  if (!session) return { session: null, enrolment: null };
  const enrolment = await prisma.enrollment.findUnique({
    where: { studentId_sessionId: { studentId: student.id, sessionId: session.id } },
    include: { class: { include: { classTeacher: true } } },
  });
  return { session, enrolment };
}

router.get(
  "/",
  requirePermission("students.read"),
  asyncHandler(async (req, res) => {
    const { page, pageSize, skip, take } = paginationFrom(req.query, 10);
    const search = String(req.query.search ?? "").trim();
    const status = STATUSES.includes(String(req.query.status ?? "")) ? String(req.query.status) : null;
    const classId = Number.parseInt(req.query.classId ?? "", 10) || null;
    const stage = String(req.query.stage ?? "").trim() || null;
    const session = await getCurrentSession();

    const where = {};
    if (search) {
      where.OR = [
        { firstName: { contains: search, mode: "insensitive" } },
        { lastName: { contains: search, mode: "insensitive" } },
        { admissionNumber: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
      ];
    }
    if (status) where.status = status;
    if (session && (classId || stage)) {
      where.enrolments = {
        some: {
          sessionId: session.id,
          ...(classId ? { classId } : {}),
          ...(stage ? { class: { stage } } : {}),
        },
      };
    }

    const [total, students] = await Promise.all([
      prisma.student.count({ where }),
      prisma.student.findMany({
        where,
        include: {
          enrolments: session
            ? { where: { sessionId: session.id }, include: { class: { include: { classTeacher: true } } } }
            : { include: { class: { include: { classTeacher: true } } } },
          guardians: { include: { parent: true } },
        },
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        skip,
        take,
      }),
    ]);
    const ids = students.map((student) => student.id);
    const [attendance, fees] = await Promise.all([attendanceStatsForStudents(ids), feeStatsForStudents(ids)]);
    const items = students.map((student) => {
      const enrolment = student.enrolments.find((entry) => entry.status === "ACTIVE") ?? student.enrolments[0] ?? null;
      const fee = fees.get(student.id);
      return {
        ...serializeStudent(student),
        classId: enrolment?.classId ?? null,
        className: enrolment?.class?.name ?? null,
        stage: enrolment?.class?.stage ?? null,
        classTeacher: enrolment?.class?.classTeacher ? fullName(enrolment.class.classTeacher) : null,
        primaryGuardian: student.guardians.find((link) => link.isPrimary)?.parent
          ? fullName(student.guardians.find((link) => link.isPrimary).parent)
          : student.guardians[0]?.parent
            ? fullName(student.guardians[0].parent)
            : null,
        attendanceRate: attendance.get(student.id)?.rate ?? null,
        feeStatus: fee?.status ?? "NO_INVOICE",
        outstanding: fee?.outstanding ?? 0,
      };
    });
    res.json(paginated(items, total, { page, pageSize }));
  }),
);

router.get(
  "/:id",
  requirePermission("students.read"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const student = await prisma.student.findUnique({
      where: { id },
      include: {
        enrolments: { include: { class: { include: { classTeacher: true } }, session: true }, orderBy: { enrolledAt: "desc" } },
        guardians: { include: { parent: true } },
        invoices: { include: { payments: { where: { status: "COMPLETED" } } } },
      },
    });
    if (!student) throw notFound("Student not found.");
    const [attendance, fees] = await Promise.all([attendanceStatsForStudents([id]), feeStatsForStudents([id])]);
    res.json({
      student: {
        ...serializeStudent(student),
        enrolments: student.enrolments.map((entry) => ({
          id: entry.id,
          classId: entry.classId,
          className: entry.class.name,
          stage: entry.class.stage,
          classTeacher: entry.class.classTeacher ? fullName(entry.class.classTeacher) : null,
          sessionId: entry.sessionId,
          sessionName: entry.session.name,
          status: entry.status,
        })),
        guardians: student.guardians.map((link) => ({
          parentId: link.parentId,
          name: fullName(link.parent),
          relationship: link.relationship || "Guardian",
          isPrimary: link.isPrimary,
          phone: link.parent.phone,
          email: link.parent.email,
        })),
        attendance: attendance.get(id),
        fees: fees.get(id),
      },
    });
  }),
);

const studentSchema = z.object({
  firstName: requiredString("First name", 2, 80),
  lastName: requiredString("Last name", 2, 80),
  middleName: optionalString(80),
  gender: genderSchema,
  dateOfBirth: z.union([z.literal(""), dateOnlySchema]).optional().nullable(),
  address: optionalString(300),
  phone: phoneSchema,
  email: z.union([z.literal(""), emailSchema]).optional().nullable(),
  admissionNumber: optionalString(40),
  classId: z.coerce.number().int().positive().optional().nullable(),
  status: z.enum(STATUSES).optional(),
  admittedAt: dateOnlySchema.optional(),
});

router.post(
  "/",
  requirePermission("students.write"),
  asyncHandler(async (req, res) => {
    const body = validate(studentSchema, req.body);
    const admissionNumber = body.admissionNumber || (await nextReference("admission", "ADM", 5));
    const existing = await prisma.student.findUnique({ where: { admissionNumber } });
    if (existing) {
      throw conflict("A student with this admission number already exists.", "DUPLICATE_ADMISSION_NUMBER", {
        admissionNumber: "This admission number is already in use.",
      });
    }
    if (body.classId) {
      const session = await getCurrentSession();
      if (!session) throw unprocessable("Create an academic session before assigning students to classes.", { classId: "No current academic session is configured." });
      const classroom = await prisma.schoolClass.findUnique({ where: { id: body.classId } });
      if (!classroom) throw unprocessable("Choose a valid class.", { classId: "Class not found." });
    }
    const session = await getCurrentSession();
    const created = await prisma.$transaction(async (tx) => {
      const student = await tx.student.create({
        data: {
          admissionNumber,
          firstName: body.firstName,
          lastName: body.lastName,
          middleName: body.middleName,
          gender: body.gender,
          dateOfBirth: body.dateOfBirth ? toDateOnly(body.dateOfBirth) : null,
          address: body.address,
          phone: body.phone,
          email: body.email || null,
          status: body.status ?? "ACTIVE",
          admittedAt: body.admittedAt ? toDateOnly(body.admittedAt) : todayDateOnly(),
        },
      });
      if (body.classId && session) {
        await tx.enrollment.create({ data: { studentId: student.id, classId: body.classId, sessionId: session.id, status: "ACTIVE" } });
      }
      return student;
    });
    await audit(req, "STUDENT_REGISTERED", {
      entityType: "Student",
      entityId: created.id,
      summary: `Registered student ${fullName(created)} (${created.admissionNumber})`,
      metadata: { classId: body.classId ?? null },
    });
    res.status(201).json({ message: "Student registered.", student: serializeStudent(created) });
  }),
);

const studentUpdateSchema = studentSchema.partial();

router.patch(
  "/:id",
  requirePermission("students.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const body = validate(studentUpdateSchema, req.body);
    const existing = await prisma.student.findUnique({ where: { id } });
    if (!existing) throw notFound("Student not found.");
    if (body.admissionNumber && body.admissionNumber !== existing.admissionNumber) {
      const duplicate = await prisma.student.findUnique({ where: { admissionNumber: body.admissionNumber } });
      if (duplicate) {
        throw conflict("A student with this admission number already exists.", "DUPLICATE_ADMISSION_NUMBER", {
          admissionNumber: "This admission number is already in use.",
        });
      }
    }
    const data = {
      firstName: body.firstName ?? undefined,
      lastName: body.lastName ?? undefined,
      middleName: body.middleName === undefined ? undefined : body.middleName,
      gender: body.gender ?? undefined,
      dateOfBirth: body.dateOfBirth === undefined ? undefined : body.dateOfBirth ? toDateOnly(body.dateOfBirth) : null,
      address: body.address === undefined ? undefined : body.address,
      phone: body.phone === undefined ? undefined : body.phone,
      email: body.email === undefined ? undefined : body.email || null,
      admissionNumber: body.admissionNumber ?? undefined,
      status: body.status ?? undefined,
      admittedAt: body.admittedAt ? toDateOnly(body.admittedAt) : undefined,
    };
    const updated = await prisma.student.update({ where: { id }, data });
    const changes = changedFields(existing, updated, ["firstName", "lastName", "middleName", "gender", "status", "admissionNumber", "email", "phone", "address"]);
    await audit(req, "STUDENT_UPDATED", {
      entityType: "Student",
      entityId: id,
      summary: `Updated student ${fullName(updated)} (${updated.admissionNumber})`,
      metadata: changes,
    });
    res.json({ message: "Student record updated.", student: serializeStudent(updated) });
  }),
);

const enrolmentSchema = z.object({
  classId: idParam,
  status: z.enum(["ACTIVE", "TRANSFERRED", "WITHDRAWN", "GRADUATED", "SUSPENDED"]).optional().default("ACTIVE"),
});

router.patch(
  "/:id/enrolment",
  requirePermission("students.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const body = validate(enrolmentSchema, req.body);
    const student = await prisma.student.findUnique({ where: { id } });
    if (!student) throw notFound("Student not found.");
    const session = await getCurrentSession();
    if (!session) throw unprocessable("Create an academic session before assigning classes.", { classId: "No current academic session is configured." });
    const classroom = await prisma.schoolClass.findUnique({ where: { id: body.classId } });
    if (!classroom) throw unprocessable("Choose a valid class.", { classId: "Class not found." });
    const before = await prisma.enrollment.findUnique({ where: { studentId_sessionId: { studentId: id, sessionId: session.id } } });
    const enrolment = await prisma.enrollment.upsert({
      where: { studentId_sessionId: { studentId: id, sessionId: session.id } },
      create: { studentId: id, classId: body.classId, sessionId: session.id, status: body.status },
      update: { classId: body.classId, status: body.status },
    });
    await audit(req, "STUDENT_ENROLMENT_UPDATED", {
      entityType: "Enrollment",
      entityId: enrolment.id,
      summary: `${fullName(student)} placed in ${classroom.name} for ${session.name} (${body.status})`,
      metadata: { before: before ? { classId: before.classId, status: before.status } : null, after: { classId: enrolment.classId, status: enrolment.status } },
    });
    res.json({ message: "Class placement saved.", enrolment: { id: enrolment.id, classId: enrolment.classId, className: classroom.name, status: enrolment.status, sessionName: session.name } });
  }),
);

router.delete(
  "/:id",
  requirePermission("students.delete"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const student = await prisma.student.findUnique({
      where: { id },
      include: {
        _count: { select: { attendance: true, results: true, invoices: true, payments: true, submissions: true } },
      },
    });
    if (!student) throw notFound("Student not found.");
    const records = student._count.attendance + student._count.results + student._count.invoices + student._count.payments + student._count.submissions;
    if (records > 0) {
      throw conflict(
        "This student has attendance, results, assignment or fee records and cannot be deleted. Change the student's status to Withdrawn or Transferred instead.",
        "STUDENT_HAS_RECORDS",
      );
    }
    await prisma.student.delete({ where: { id } });
    await audit(req, "STUDENT_DELETED", {
      entityType: "Student",
      entityId: id,
      summary: `Deleted student ${fullName(student)} (${student.admissionNumber})`,
    });
    res.json({ message: "Student record deleted.", ok: true });
  }),
);

const guardianLinkSchema = z.object({
  parentId: idParam,
  relationship: optionalString(40),
  isPrimary: z.boolean().optional().default(false),
});

router.post(
  "/:id/guardians",
  requirePermission("parents.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const body = validate(guardianLinkSchema, req.body);
    const [student, parent] = await Promise.all([prisma.student.findUnique({ where: { id } }), prisma.parent.findUnique({ where: { id: body.parentId } })]);
    if (!student) throw notFound("Student not found.");
    if (!parent) throw unprocessable("Choose a valid parent or guardian.", { parentId: "Parent not found." });
    if (body.isPrimary) {
      await prisma.parentStudent.updateMany({ where: { studentId: id }, data: { isPrimary: false } });
    }
    await prisma.parentStudent.upsert({
      where: { parentId_studentId: { parentId: body.parentId, studentId: id } },
      create: { parentId: body.parentId, studentId: id, relationship: body.relationship, isPrimary: body.isPrimary },
      update: { relationship: body.relationship ?? undefined, isPrimary: body.isPrimary },
    });
    await audit(req, "STUDENT_GUARDIAN_LINKED", {
      entityType: "Student",
      entityId: id,
      summary: `Linked guardian ${fullName(parent)} to ${fullName(student)}`,
    });
    res.status(201).json({ message: "Guardian linked to student." });
  }),
);

router.delete(
  "/:id/guardians/:parentId",
  requirePermission("parents.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const parentId = validate(idParam, req.params.parentId);
    const result = await prisma.parentStudent.deleteMany({ where: { studentId: id, parentId } });
    if (result.count === 0) throw notFound("Guardian link not found.");
    await audit(req, "STUDENT_GUARDIAN_UNLINKED", { entityType: "Student", entityId: id, summary: `Unlinked guardian ${parentId} from student ${id}` });
    res.json({ message: "Guardian unlinked.", ok: true });
  }),
);

export default router;
