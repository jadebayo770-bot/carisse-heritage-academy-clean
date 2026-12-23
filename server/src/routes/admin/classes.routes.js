import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { requirePermission } from "../../lib/auth.js";
import { asyncHandler, conflict, notFound, unprocessable } from "../../lib/errors.js";
import { validate, idParam, optionalString, requiredString } from "../../lib/validation.js";
import { audit, changedFields } from "../../lib/audit.js";
import { getCurrentSession } from "../../lib/grading.js";
import { formatDateOnly } from "../../lib/time.js";
import { fullName, initialsOf } from "../../services/summaries.js";

const router = Router();

async function classRows(classes) {
  const session = await getCurrentSession();
  const counts = session
    ? await prisma.enrollment.groupBy({
        by: ["classId"],
        where: { sessionId: session.id, status: "ACTIVE" },
        _count: { _all: true },
      })
    : [];
  return classes.map((item) => ({
    id: item.id,
    name: item.name,
    stage: item.stage,
    level: item.level,
    capacity: item.capacity,
    room: item.room,
    isActive: item.isActive,
    classTeacherId: item.classTeacherId,
    classTeacher: item.classTeacher ? { id: item.classTeacher.id, name: fullName(item.classTeacher) } : null,
    students: counts.find((row) => row.classId === item.id)?._count._all ?? 0,
    subjects: item.classSubjects.map((entry) => ({
      id: entry.id,
      subjectId: entry.subjectId,
      subjectName: entry.subject.name,
      subjectCode: entry.subject.code,
      teacherId: entry.teacherId,
      teacherName: entry.teacher ? fullName(entry.teacher) : null,
    })),
  }));
}

const classInclude = {
  classTeacher: true,
  classSubjects: { include: { subject: true, teacher: true }, orderBy: { subject: { name: "asc" } } },
};

router.get(
  "/classes",
  requirePermission("classes.read"),
  asyncHandler(async (req, res) => {
    const session = await getCurrentSession();
    const classes = await prisma.schoolClass.findMany({ include: classInclude, orderBy: [{ stage: "asc" }, { name: "asc" }] });
    res.json({ items: await classRows(classes), sessionName: session?.name ?? null });
  }),
);

const classSchema = z.object({
  name: requiredString("Class name", 2, 60),
  stage: requiredString("Stage", 2, 60),
  level: optionalString(60),
  capacity: z.coerce.number().int().min(1, "Capacity must be at least 1.").max(500).optional().default(30),
  room: optionalString(40),
  classTeacherId: z.union([z.literal(""), z.null(), idParam]).optional(),
  isActive: z.boolean().optional().default(true),
});

router.post(
  "/classes",
  requirePermission("classes.write"),
  asyncHandler(async (req, res) => {
    const body = validate(classSchema, req.body);
    const existing = await prisma.schoolClass.findUnique({ where: { name: body.name } });
    if (existing) throw conflict("A class with this name already exists.", "DUPLICATE_CLASS", { name: "This class name is already in use." });
    if (body.classTeacherId) {
      const teacher = await prisma.teacher.findUnique({ where: { id: Number(body.classTeacherId) } });
      if (!teacher) throw unprocessable("Choose a valid class teacher.", { classTeacherId: "Teacher not found." });
    }
    const created = await prisma.schoolClass.create({
      data: {
        name: body.name,
        stage: body.stage,
        level: body.level,
        capacity: body.capacity,
        room: body.room,
        classTeacherId: body.classTeacherId ? Number(body.classTeacherId) : null,
        isActive: body.isActive,
      },
      include: classInclude,
    });
    await audit(req, "CLASS_CREATED", { entityType: "SchoolClass", entityId: created.id, summary: `Created class ${created.name} (${created.stage})` });
    const [row] = await classRows([created]);
    res.status(201).json({ message: "Class created.", item: row });
  }),
);

const classUpdateSchema = classSchema.partial();

router.patch(
  "/classes/:id",
  requirePermission("classes.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const body = validate(classUpdateSchema, req.body);
    const existing = await prisma.schoolClass.findUnique({ where: { id } });
    if (!existing) throw notFound("Class not found.");
    if (body.name && body.name !== existing.name) {
      if (await prisma.schoolClass.findUnique({ where: { name: body.name } })) {
        throw conflict("A class with this name already exists.", "DUPLICATE_CLASS", { name: "This class name is already in use." });
      }
    }
    if (body.classTeacherId) {
      const teacher = await prisma.teacher.findUnique({ where: { id: Number(body.classTeacherId) } });
      if (!teacher) throw unprocessable("Choose a valid class teacher.", { classTeacherId: "Teacher not found." });
    }
    const updated = await prisma.schoolClass.update({
      where: { id },
      data: {
        name: body.name ?? undefined,
        stage: body.stage ?? undefined,
        level: body.level === undefined ? undefined : body.level,
        capacity: body.capacity ?? undefined,
        room: body.room === undefined ? undefined : body.room,
        classTeacherId: body.classTeacherId === undefined ? undefined : body.classTeacherId ? Number(body.classTeacherId) : null,
        isActive: body.isActive ?? undefined,
      },
      include: classInclude,
    });
    await audit(req, "CLASS_UPDATED", {
      entityType: "SchoolClass",
      entityId: id,
      summary: `Updated class ${updated.name}`,
      metadata: changedFields(existing, updated, ["name", "stage", "level", "capacity", "room", "classTeacherId", "isActive"]),
    });
    const [row] = await classRows([updated]);
    res.json({ message: "Class updated.", item: row });
  }),
);

router.delete(
  "/classes/:id",
  requirePermission("classes.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const classroom = await prisma.schoolClass.findUnique({
      where: { id },
      include: { _count: { select: { enrolments: true, assessments: true, assignments: true, feeStructures: true, attendance: true } } },
    });
    if (!classroom) throw notFound("Class not found.");
    const records = classroom._count.enrolments + classroom._count.assessments + classroom._count.assignments + classroom._count.feeStructures + classroom._count.attendance;
    if (records > 0) {
      throw conflict("This class has students or records linked to it and cannot be deleted. You can make it inactive instead.", "CLASS_HAS_RECORDS");
    }
    await prisma.schoolClass.delete({ where: { id } });
    await audit(req, "CLASS_DELETED", { entityType: "SchoolClass", entityId: id, summary: `Deleted class ${classroom.name}` });
    res.json({ message: "Class deleted.", ok: true });
  }),
);

const subjectAssignSchema = z.object({
  subjectId: idParam,
  teacherId: z.union([z.literal(""), z.null(), idParam]).optional(),
});

router.post(
  "/classes/:id/subjects",
  requirePermission("classes.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const body = validate(subjectAssignSchema, req.body);
    const [classroom, subject] = await Promise.all([prisma.schoolClass.findUnique({ where: { id } }), prisma.subject.findUnique({ where: { id: body.subjectId } })]);
    if (!classroom) throw notFound("Class not found.");
    if (!subject) throw unprocessable("Choose a valid subject.", { subjectId: "Subject not found." });
    const teacherId = body.teacherId ? Number(body.teacherId) : null;
    if (teacherId) {
      const teacher = await prisma.teacher.findUnique({ where: { id: teacherId } });
      if (!teacher) throw unprocessable("Choose a valid teacher.", { teacherId: "Teacher not found." });
    }
    const link = await prisma.classSubject.upsert({
      where: { classId_subjectId: { classId: id, subjectId: body.subjectId } },
      create: { classId: id, subjectId: body.subjectId, teacherId },
      update: { teacherId },
    });
    await audit(req, "CLASS_SUBJECT_ASSIGNED", {
      entityType: "ClassSubject",
      entityId: link.id,
      summary: `${subject.name} assigned to ${classroom.name}${teacherId ? ` (teacher ${teacherId})` : " (no teacher yet)"}`,
    });
    res.status(201).json({ message: "Subject assigned to class.", id: link.id });
  }),
);

router.delete(
  "/class-subjects/:id",
  requirePermission("classes.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const link = await prisma.classSubject.findUnique({ where: { id }, include: { class: true, subject: true } });
    if (!link) throw notFound("Class subject assignment not found.");
    await prisma.classSubject.delete({ where: { id } });
    await audit(req, "CLASS_SUBJECT_REMOVED", {
      entityType: "ClassSubject",
      entityId: id,
      summary: `Removed ${link.subject.name} from ${link.class.name}`,
    });
    res.json({ message: "Subject removed from class.", ok: true });
  }),
);

router.get(
  "/classes/:id/students",
  requirePermission("classes.read"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const classroom = await prisma.schoolClass.findUnique({ where: { id }, include: { classTeacher: true } });
    if (!classroom) throw notFound("Class not found.");
    const session = await getCurrentSession();
    if (!session) return res.json({ class: { id: classroom.id, name: classroom.name }, items: [] });
    const enrolments = await prisma.enrollment.findMany({
      where: { classId: id, sessionId: session.id, status: "ACTIVE" },
      include: { student: { include: { guardians: { include: { parent: true } } } } },
      orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }],
    });
    res.json({
      class: { id: classroom.id, name: classroom.name, stage: classroom.stage, classTeacher: classroom.classTeacher ? fullName(classroom.classTeacher) : null },
      sessionName: session.name,
      items: enrolments.map((entry) => ({
        id: entry.student.id,
        name: fullName(entry.student),
        initials: initialsOf(entry.student),
        admissionNumber: entry.student.admissionNumber,
        gender: entry.student.gender,
        status: entry.student.status,
        dateOfBirth: formatDateOnly(entry.student.dateOfBirth),
        guardians: entry.student.guardians.map((link) => ({ name: fullName(link.parent), relationship: link.relationship, phone: link.parent.phone })),
      })),
    });
  }),
);

export default router;
