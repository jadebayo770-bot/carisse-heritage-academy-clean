import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { requirePermission } from "../../lib/auth.js";
import { asyncHandler, conflict, notFound, unprocessable } from "../../lib/errors.js";
import { validate, idParam, optionalString } from "../../lib/validation.js";
import { isTime } from "../../lib/time.js";
import { audit } from "../../lib/audit.js";
import { fullName } from "../../services/summaries.js";

const router = Router();

function entryRow(entry) {
  return {
    id: entry.id,
    classId: entry.classId,
    className: entry.class.name,
    stage: entry.class.stage,
    subjectId: entry.subjectId,
    subjectName: entry.subject.name,
    subjectCode: entry.subject.code,
    teacherId: entry.teacherId,
    teacherName: entry.teacher ? fullName(entry.teacher) : null,
    dayOfWeek: entry.dayOfWeek,
    startTime: entry.startTime,
    endTime: entry.endTime,
    room: entry.room,
  };
}

const include = { class: true, subject: true, teacher: true };

router.get(
  "/",
  requirePermission("timetable.read"),
  asyncHandler(async (req, res) => {
    const classId = Number.parseInt(req.query.classId ?? "", 10) || null;
    const entries = await prisma.timetableEntry.findMany({
      where: classId ? { classId } : {},
      include,
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
    });
    const periodsMap = new Map();
    for (const entry of entries) periodsMap.set(`${entry.startTime}-${entry.endTime}`, { startTime: entry.startTime, endTime: entry.endTime });
    res.json({
      items: entries.map(entryRow),
      periods: [...periodsMap.values()].sort((a, b) => a.startTime.localeCompare(b.startTime)),
    });
  }),
);

const entrySchema = z.object({
  classId: idParam,
  subjectId: idParam,
  teacherId: z.union([z.literal(""), z.null(), idParam]).optional(),
  dayOfWeek: z.coerce.number().int().min(1, "Day must be Monday to Friday.").max(5, "Day must be Monday to Friday."),
  startTime: z.string().refine(isTime, "Use HH:MM for the start time."),
  endTime: z.string().refine(isTime, "Use HH:MM for the end time."),
  room: optionalString(40),
});

async function validateEntry(body, excludeId = null) {
  const fields = {};
  if (body.endTime <= body.startTime) fields.endTime = "End time must be after the start time.";
  const [classroom, subject] = await Promise.all([
    prisma.schoolClass.findUnique({ where: { id: body.classId } }),
    prisma.subject.findUnique({ where: { id: body.subjectId } }),
  ]);
  if (!classroom) fields.classId = "Class not found.";
  if (!subject) fields.subjectId = "Subject not found.";
  if (Object.keys(fields).length) throw unprocessable("Please check the timetable entry.", fields);
  const classSubject = await prisma.classSubject.findUnique({
    where: { classId_subjectId: { classId: body.classId, subjectId: body.subjectId } },
  });
  if (!classSubject) {
    throw unprocessable("Assign this subject to the class before adding it to the timetable.", { subjectId: "Subject is not assigned to this class yet." });
  }
  const teacherId = body.teacherId ? Number(body.teacherId) : classSubject.teacherId ?? null;
  if (teacherId) {
    const teacher = await prisma.teacher.findUnique({ where: { id: teacherId } });
    if (!teacher) throw unprocessable("Choose a valid teacher.", { teacherId: "Teacher not found." });
  }
  const clashWhere = {
    dayOfWeek: body.dayOfWeek,
    startTime: { lt: body.endTime },
    endTime: { gt: body.startTime },
    ...(excludeId ? { id: { not: excludeId } } : {}),
  };
  const classClash = await prisma.timetableEntry.findFirst({ where: { ...clashWhere, classId: body.classId }, include: { subject: true } });
  if (classClash) {
    throw conflict(`${classroom.name} already has ${classClash.subject.name} at ${classClash.startTime}–${classClash.endTime} on that day.`, "TIMETABLE_CLASH");
  }
  if (teacherId) {
    const teacherClash = await prisma.timetableEntry.findFirst({ where: { ...clashWhere, teacherId }, include: { class: true, subject: true } });
    if (teacherClash) {
      throw conflict(`The teacher is already teaching ${teacherClash.subject.name} with ${teacherClash.class.name} at ${teacherClash.startTime}–${teacherClash.endTime}.`, "TIMETABLE_CLASH");
    }
  }
  return { teacherId, classroom, subject };
}

router.post(
  "/",
  requirePermission("timetable.write"),
  asyncHandler(async (req, res) => {
    const body = validate(entrySchema, req.body);
    const { teacherId, classroom, subject } = await validateEntry(body);
    const created = await prisma.timetableEntry.create({
      data: {
        classId: body.classId,
        subjectId: body.subjectId,
        teacherId,
        dayOfWeek: body.dayOfWeek,
        startTime: body.startTime,
        endTime: body.endTime,
        room: body.room,
      },
      include,
    });
    await audit(req, "TIMETABLE_ENTRY_CREATED", {
      entityType: "TimetableEntry",
      entityId: created.id,
      summary: `Timetable: ${subject.name} for ${classroom.name} on day ${body.dayOfWeek} ${body.startTime}–${body.endTime}`,
    });
    res.status(201).json({ message: "Lesson added to the timetable.", item: entryRow(created) });
  }),
);

const entryUpdateSchema = entrySchema.partial();

router.patch(
  "/:id",
  requirePermission("timetable.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const body = validate(entryUpdateSchema, req.body);
    const existing = await prisma.timetableEntry.findUnique({ where: { id } });
    if (!existing) throw notFound("Timetable entry not found.");
    const merged = {
      classId: body.classId ?? existing.classId,
      subjectId: body.subjectId ?? existing.subjectId,
      teacherId: body.teacherId === undefined ? existing.teacherId : body.teacherId || null,
      dayOfWeek: body.dayOfWeek ?? existing.dayOfWeek,
      startTime: body.startTime ?? existing.startTime,
      endTime: body.endTime ?? existing.endTime,
      room: body.room === undefined ? existing.room : body.room,
    };
    // When the class/subject changes and teacher was not specified, pick the new class-subject teacher.
    if ((body.classId || body.subjectId) && body.teacherId === undefined) merged.teacherId = null;
    const { teacherId } = await validateEntry(merged, id);
    const updated = await prisma.timetableEntry.update({
      where: { id },
      data: {
        classId: merged.classId,
        subjectId: merged.subjectId,
        teacherId,
        dayOfWeek: merged.dayOfWeek,
        startTime: merged.startTime,
        endTime: merged.endTime,
        room: merged.room,
      },
      include,
    });
    await audit(req, "TIMETABLE_ENTRY_UPDATED", {
      entityType: "TimetableEntry",
      entityId: id,
      summary: `Timetable updated: ${updated.subject.name} for ${updated.class.name} on day ${updated.dayOfWeek} ${updated.startTime}–${updated.endTime}`,
    });
    res.json({ message: "Timetable entry updated.", item: entryRow(updated) });
  }),
);

router.delete(
  "/:id",
  requirePermission("timetable.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const existing = await prisma.timetableEntry.findUnique({ where: { id }, include });
    if (!existing) throw notFound("Timetable entry not found.");
    await prisma.timetableEntry.delete({ where: { id } });
    await audit(req, "TIMETABLE_ENTRY_DELETED", {
      entityType: "TimetableEntry",
      entityId: id,
      summary: `Removed timetable lesson: ${existing.subject.name} for ${existing.class.name}`,
    });
    res.json({ message: "Timetable entry removed.", ok: true });
  }),
);

export default router;
