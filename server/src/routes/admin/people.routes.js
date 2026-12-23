import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { requirePermission } from "../../lib/auth.js";
import { asyncHandler, conflict, notFound, unprocessable } from "../../lib/errors.js";
import {
  validate,
  idParam,
  emailSchema,
  optionalString,
  phoneSchema,
  genderSchema,
  requiredString,
  passwordSchema,
} from "../../lib/validation.js";
import { paginationFrom, paginated } from "../../lib/pagination.js";
import { nextReference } from "../../lib/sequences.js";
import { audit, changedFields } from "../../lib/audit.js";
import { generateTempPassword, hashPassword, passwordProblem } from "../../lib/crypto.js";
import { formatDateOnly } from "../../lib/time.js";
import { getActiveGradingSystem, getCurrentSession } from "../../lib/grading.js";
import { fullName, initialsOf } from "../../services/summaries.js";

const router = Router();

async function roleByName(name) {
  const role = await prisma.role.findUnique({ where: { name } });
  if (!role) throw unprocessable("Account roles are not configured. Run the database seed.", { role: "Missing role configuration." });
  return role;
}

/* ================================================================ teachers */

const teacherInclude = {
  user: true,
  classTeacherOf: true,
  classSubjects: { include: { class: true, subject: true }, orderBy: [{ class: { name: "asc" } }, { subject: { name: "asc" } }] },
};

function serializeTeacher(teacher) {
  return {
    id: teacher.id,
    staffNumber: teacher.staffNumber,
    firstName: teacher.firstName,
    lastName: teacher.lastName,
    name: fullName(teacher),
    initials: initialsOf(teacher),
    email: teacher.email,
    phone: teacher.phone,
    gender: teacher.gender,
    qualification: teacher.qualification,
    address: teacher.address,
    isActive: teacher.isActive,
    createdAt: teacher.createdAt,
    account: teacher.user
      ? { id: teacher.user.id, email: teacher.user.email, isActive: teacher.user.isActive, lastLoginAt: teacher.user.lastLoginAt, mustChangePassword: teacher.user.mustChangePassword }
      : null,
    formClasses: teacher.classTeacherOf.map((item) => ({ id: item.id, name: item.name })),
    assignments: teacher.classSubjects.map((entry) => ({
      id: entry.id,
      classId: entry.classId,
      className: entry.class.name,
      subjectId: entry.subjectId,
      subjectName: entry.subject.name,
      subjectCode: entry.subject.code,
    })),
  };
}

router.get(
  "/teachers",
  requirePermission("teachers.read"),
  asyncHandler(async (req, res) => {
    const { page, pageSize, skip, take } = paginationFrom(req.query, 10);
    const search = String(req.query.search ?? "").trim();
    const where = search
      ? {
          OR: [
            { firstName: { contains: search, mode: "insensitive" } },
            { lastName: { contains: search, mode: "insensitive" } },
            { staffNumber: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
          ],
        }
      : {};
    const [total, teachers] = await Promise.all([
      prisma.teacher.count({ where }),
      prisma.teacher.findMany({ where, include: teacherInclude, orderBy: [{ lastName: "asc" }, { firstName: "asc" }], skip, take }),
    ]);
    res.json(paginated(teachers.map(serializeTeacher), total, { page, pageSize }));
  }),
);

const accountFields = {
  createAccount: z.boolean().optional().default(true),
  password: z.union([z.literal(""), z.string()]).optional().nullable(),
};

const teacherSchema = z.object({
  firstName: requiredString("First name", 2, 80),
  lastName: requiredString("Last name", 2, 80),
  email: z.union([z.literal(""), emailSchema]).optional().nullable(),
  phone: phoneSchema,
  gender: z.union([z.literal(""), genderSchema]).optional().nullable(),
  qualification: optionalString(160),
  address: optionalString(300),
  staffNumber: optionalString(40),
  ...accountFields,
});

router.post(
  "/teachers",
  requirePermission("teachers.write"),
  asyncHandler(async (req, res) => {
    const body = validate(teacherSchema, req.body);
    if (body.createAccount && !body.email) {
      throw unprocessable("An email address is required to create a teacher account.", { email: "Enter an email address." });
    }
    if (body.password) {
      const problem = passwordProblem(body.password);
      if (problem) throw unprocessable(problem, { password: problem });
    }
    const staffNumber = body.staffNumber || (await nextReference("staff", "STF", 5));
    if (await prisma.teacher.findUnique({ where: { staffNumber } })) {
      throw conflict("A teacher with this staff number already exists.", "DUPLICATE_STAFF_NUMBER", { staffNumber: "This staff number is already in use." });
    }
    if (body.email && (await prisma.teacher.findUnique({ where: { email: body.email } }))) {
      throw conflict("A teacher with this email address already exists.", "DUPLICATE_EMAIL", { email: "This email is already in use." });
    }
    if (body.createAccount && (await prisma.user.findUnique({ where: { email: body.email } }))) {
      throw conflict("A user account with this email address already exists.", "DUPLICATE_EMAIL", { email: "An account already exists for this email." });
    }
    const role = body.createAccount ? await roleByName("TEACHER") : null;
    const temporaryPassword = body.createAccount && !body.password ? generateTempPassword() : null;
    const passwordHash = body.createAccount ? await hashPassword(body.password || temporaryPassword) : null;
    const created = await prisma.$transaction(async (tx) => {
      const user = body.createAccount
        ? await tx.user.create({
            data: {
              email: body.email,
              firstName: body.firstName,
              lastName: body.lastName,
              passwordHash,
              roleId: role.id,
              mustChangePassword: true,
            },
          })
        : null;
      return tx.teacher.create({
        data: {
          staffNumber,
          firstName: body.firstName,
          lastName: body.lastName,
          email: body.email || null,
          phone: body.phone,
          gender: body.gender || null,
          qualification: body.qualification,
          address: body.address,
          userId: user?.id ?? null,
        },
        include: teacherInclude,
      });
    });
    await audit(req, "TEACHER_REGISTERED", {
      entityType: "Teacher",
      entityId: created.id,
      summary: `Registered teacher ${fullName(created)} (${created.staffNumber})${created.user ? " with portal account" : ""}`,
    });
    if (created.user) {
      await audit(req, "ACCOUNT_CREATED", {
        entityType: "User",
        entityId: created.user.id,
        summary: `Created teacher account for ${created.email}`,
      });
    }
    res.status(201).json({
      message: "Teacher registered.",
      teacher: serializeTeacher(created),
      account: created.user ? { email: created.user.email, temporaryPassword } : null,
    });
  }),
);

const teacherUpdateSchema = teacherSchema.partial();

router.patch(
  "/teachers/:id",
  requirePermission("teachers.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const body = validate(teacherUpdateSchema, req.body);
    const existing = await prisma.teacher.findUnique({ where: { id }, include: teacherInclude });
    if (!existing) throw notFound("Teacher not found.");
    const email = body.email === undefined ? undefined : body.email || null;
    if (email && email !== existing.email) {
      if (await prisma.teacher.findUnique({ where: { email } })) {
        throw conflict("A teacher with this email address already exists.", "DUPLICATE_EMAIL", { email: "This email is already in use." });
      }
      if (existing.user && (await prisma.user.findFirst({ where: { email, id: { not: existing.user.id } } }))) {
        throw conflict("A user account with this email address already exists.", "DUPLICATE_EMAIL", { email: "An account already exists for this email." });
      }
    }
    const updated = await prisma.$transaction(async (tx) => {
      if (existing.user) {
        await tx.user.update({
          where: { id: existing.user.id },
          data: {
            ...(email ? { email } : {}),
            firstName: body.firstName ?? undefined,
            lastName: body.lastName ?? undefined,
          },
        });
      }
      return tx.teacher.update({
        where: { id },
        data: {
          firstName: body.firstName ?? undefined,
          lastName: body.lastName ?? undefined,
          email,
          phone: body.phone === undefined ? undefined : body.phone,
          gender: body.gender === undefined ? undefined : body.gender || null,
          qualification: body.qualification === undefined ? undefined : body.qualification,
          address: body.address === undefined ? undefined : body.address,
          staffNumber: body.staffNumber ?? undefined,
        },
        include: teacherInclude,
      });
    });
    await audit(req, "TEACHER_UPDATED", {
      entityType: "Teacher",
      entityId: id,
      summary: `Updated teacher ${fullName(updated)} (${updated.staffNumber})`,
      metadata: changedFields(existing, updated, ["firstName", "lastName", "email", "phone", "qualification", "address"]),
    });
    res.json({ message: "Teacher profile updated.", teacher: serializeTeacher(updated) });
  }),
);

const accountToggleSchema = z.object({ isActive: z.boolean() });

router.patch(
  "/teachers/:id/account",
  requirePermission("users.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const { isActive } = validate(accountToggleSchema, req.body);
    const teacher = await prisma.teacher.findUnique({ where: { id }, include: { user: true } });
    if (!teacher) throw notFound("Teacher not found.");
    if (!teacher.user) throw unprocessable("This teacher does not have a portal account yet.", { account: "No linked account." });
    await prisma.$transaction([
      prisma.user.update({ where: { id: teacher.user.id }, data: { isActive } }),
      prisma.teacher.update({ where: { id }, data: { isActive } }),
      ...(isActive ? [] : [prisma.session.updateMany({ where: { userId: teacher.user.id, revokedAt: null }, data: { revokedAt: new Date() } })]),
    ]);
    await audit(req, isActive ? "ACCOUNT_ACTIVATED" : "ACCOUNT_DEACTIVATED", {
      entityType: "User",
      entityId: teacher.user.id,
      summary: `${isActive ? "Activated" : "Deactivated"} teacher account for ${teacher.email}`,
    });
    res.json({ message: isActive ? "Teacher account activated." : "Teacher account deactivated.", isActive });
  }),
);

router.delete(
  "/teachers/:id",
  requirePermission("teachers.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const teacher = await prisma.teacher.findUnique({ where: { id }, include: { user: true, _count: { select: { assignments: true } } } });
    if (!teacher) throw notFound("Teacher not found.");
    if (teacher._count.assignments > 0) {
      throw conflict("This teacher has assignments on record and cannot be deleted. Deactivate their account or remove their assignments first.", "TEACHER_HAS_RECORDS");
    }
    await prisma.$transaction([
      prisma.classSubject.updateMany({ where: { teacherId: id }, data: { teacherId: null } }),
      prisma.timetableEntry.updateMany({ where: { teacherId: id }, data: { teacherId: null } }),
      ...(teacher.userId ? [prisma.user.delete({ where: { id: teacher.userId } })] : []),
      prisma.teacher.delete({ where: { id } }),
    ]);
    await audit(req, "TEACHER_DELETED", {
      entityType: "Teacher",
      entityId: id,
      summary: `Deleted teacher ${fullName(teacher)} (${teacher.staffNumber})`,
    });
    res.json({ message: "Teacher deleted.", ok: true });
  }),
);

/* ================================================================ parents */

const parentInclude = {
  user: true,
  students: { include: { student: { include: { enrolments: true } } }, orderBy: { id: "asc" } },
};

async function parentRows(parents) {
  const session = await getCurrentSession();
  const classIds = parents.flatMap((parent) => parent.students.map((link) => link.studentId));
  const enrolments = session && classIds.length
    ? await prisma.enrollment.findMany({
        where: { sessionId: session.id, studentId: { in: classIds } },
        include: { class: true },
      })
    : [];
  return parents.map((parent) => ({
    id: parent.id,
    firstName: parent.firstName,
    lastName: parent.lastName,
    name: fullName(parent),
    initials: initialsOf(parent),
    email: parent.email,
    phone: parent.phone,
    address: parent.address,
    occupation: parent.occupation,
    createdAt: parent.createdAt,
    account: parent.user
      ? { id: parent.user.id, email: parent.user.email, isActive: parent.user.isActive, lastLoginAt: parent.user.lastLoginAt, mustChangePassword: parent.user.mustChangePassword }
      : null,
    children: parent.students.map((link) => {
      const placement = enrolments.find((entry) => entry.studentId === link.studentId);
      return {
        studentId: link.studentId,
        name: fullName(link.student),
        admissionNumber: link.student.admissionNumber,
        className: placement?.class?.name ?? null,
        status: link.student.status,
        relationship: link.relationship || "Guardian",
        isPrimary: link.isPrimary,
      };
    }),
  }));
}

router.get(
  "/parents",
  requirePermission("parents.read"),
  asyncHandler(async (req, res) => {
    const { page, pageSize, skip, take } = paginationFrom(req.query, 10);
    const search = String(req.query.search ?? "").trim();
    const where = search
      ? {
          OR: [
            { firstName: { contains: search, mode: "insensitive" } },
            { lastName: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
            { phone: { contains: search, mode: "insensitive" } },
          ],
        }
      : {};
    const [total, parents] = await Promise.all([
      prisma.parent.count({ where }),
      prisma.parent.findMany({ where, include: parentInclude, orderBy: [{ lastName: "asc" }, { firstName: "asc" }], skip, take }),
    ]);
    res.json(paginated(await parentRows(parents), total, { page, pageSize }));
  }),
);

const childLinkSchema = z.object({
  studentId: idParam,
  relationship: optionalString(40),
  isPrimary: z.boolean().optional().default(false),
});

const parentSchema = z.object({
  firstName: requiredString("First name", 2, 80),
  lastName: requiredString("Last name", 2, 80),
  email: z.union([z.literal(""), emailSchema]).optional().nullable(),
  phone: phoneSchema,
  address: optionalString(300),
  occupation: optionalString(120),
  ...accountFields,
  children: z.array(childLinkSchema).optional().default([]),
});

router.post(
  "/parents",
  requirePermission("parents.write"),
  asyncHandler(async (req, res) => {
    const body = validate(parentSchema, req.body);
    if (body.createAccount && !body.email) {
      throw unprocessable("An email address is required to create a parent account.", { email: "Enter an email address." });
    }
    if (body.password) {
      const problem = passwordProblem(body.password);
      if (problem) throw unprocessable(problem, { password: problem });
    }
    if (body.email && (await prisma.parent.findUnique({ where: { email: body.email } }))) {
      throw conflict("A parent with this email address already exists.", "DUPLICATE_EMAIL", { email: "This email is already in use." });
    }
    if (body.createAccount && (await prisma.user.findUnique({ where: { email: body.email } }))) {
      throw conflict("A user account with this email address already exists.", "DUPLICATE_EMAIL", { email: "An account already exists for this email." });
    }
    const studentIds = [...new Set(body.children.map((child) => child.studentId))];
    if (studentIds.length > 0) {
      const found = await prisma.student.count({ where: { id: { in: studentIds } } });
      if (found !== studentIds.length) {
        throw unprocessable("One or more selected children were not found.", { children: "Choose valid students." });
      }
    }
    const role = body.createAccount ? await roleByName("PARENT") : null;
    const temporaryPassword = body.createAccount && !body.password ? generateTempPassword() : null;
    const passwordHash = body.createAccount ? await hashPassword(body.password || temporaryPassword) : null;
    const created = await prisma.$transaction(async (tx) => {
      const user = body.createAccount
        ? await tx.user.create({
            data: {
              email: body.email,
              firstName: body.firstName,
              lastName: body.lastName,
              passwordHash,
              roleId: role.id,
              mustChangePassword: true,
            },
          })
        : null;
      return tx.parent.create({
        data: {
          firstName: body.firstName,
          lastName: body.lastName,
          email: body.email || null,
          phone: body.phone,
          address: body.address,
          occupation: body.occupation,
          userId: user?.id ?? null,
          students: {
            create: body.children.map((child) => ({
              studentId: child.studentId,
              relationship: child.relationship,
              isPrimary: child.isPrimary,
            })),
          },
        },
        include: parentInclude,
      });
    });
    await audit(req, "PARENT_REGISTERED", {
      entityType: "Parent",
      entityId: created.id,
      summary: `Registered parent ${fullName(created)}${created.user ? " with portal account" : ""}`,
      metadata: { children: studentIds },
    });
    const [row] = await parentRows([created]);
    res.status(201).json({
      message: "Parent registered.",
      parent: row,
      account: created.user ? { email: created.user.email, temporaryPassword } : null,
    });
  }),
);

const parentUpdateSchema = z.object({
  firstName: requiredString("First name", 2, 80).optional(),
  lastName: requiredString("Last name", 2, 80).optional(),
  email: z.union([z.literal(""), emailSchema]).optional().nullable(),
  phone: phoneSchema,
  address: optionalString(300),
  occupation: optionalString(120),
});

router.patch(
  "/parents/:id",
  requirePermission("parents.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const body = validate(parentUpdateSchema, req.body);
    const existing = await prisma.parent.findUnique({ where: { id }, include: parentInclude });
    if (!existing) throw notFound("Parent not found.");
    const email = body.email === undefined ? undefined : body.email || null;
    if (email && email !== existing.email) {
      if (await prisma.parent.findUnique({ where: { email } })) {
        throw conflict("A parent with this email address already exists.", "DUPLICATE_EMAIL", { email: "This email is already in use." });
      }
      if (existing.user && (await prisma.user.findFirst({ where: { email, id: { not: existing.user.id } } }))) {
        throw conflict("A user account with this email address already exists.", "DUPLICATE_EMAIL", { email: "An account already exists for this email." });
      }
    }
    const updated = await prisma.$transaction(async (tx) => {
      if (existing.user) {
        await tx.user.update({
          where: { id: existing.user.id },
          data: { ...(email ? { email } : {}), firstName: body.firstName ?? undefined, lastName: body.lastName ?? undefined },
        });
      }
      return tx.parent.update({
        where: { id },
        data: {
          firstName: body.firstName ?? undefined,
          lastName: body.lastName ?? undefined,
          email,
          phone: body.phone === undefined ? undefined : body.phone,
          address: body.address === undefined ? undefined : body.address,
          occupation: body.occupation === undefined ? undefined : body.occupation,
        },
        include: parentInclude,
      });
    });
    await audit(req, "PARENT_UPDATED", {
      entityType: "Parent",
      entityId: id,
      summary: `Updated parent ${fullName(updated)}`,
      metadata: changedFields(existing, updated, ["firstName", "lastName", "email", "phone", "address", "occupation"]),
    });
    const [row] = await parentRows([updated]);
    res.json({ message: "Parent profile updated.", parent: row });
  }),
);

router.patch(
  "/parents/:id/account",
  requirePermission("users.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const { isActive } = validate(accountToggleSchema, req.body);
    const parent = await prisma.parent.findUnique({ where: { id }, include: { user: true } });
    if (!parent) throw notFound("Parent not found.");
    if (!parent.user) throw unprocessable("This parent does not have a portal account yet.", { account: "No linked account." });
    await prisma.$transaction([
      prisma.user.update({ where: { id: parent.user.id }, data: { isActive } }),
      ...(isActive ? [] : [prisma.session.updateMany({ where: { userId: parent.user.id, revokedAt: null }, data: { revokedAt: new Date() } })]),
    ]);
    await audit(req, isActive ? "ACCOUNT_ACTIVATED" : "ACCOUNT_DEACTIVATED", {
      entityType: "User",
      entityId: parent.user.id,
      summary: `${isActive ? "Activated" : "Deactivated"} parent account for ${parent.email}`,
    });
    res.json({ message: isActive ? "Parent account activated." : "Parent account deactivated.", isActive });
  }),
);

router.post(
  "/parents/:id/students",
  requirePermission("parents.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const body = validate(childLinkSchema, req.body);
    const [parent, student] = await Promise.all([prisma.parent.findUnique({ where: { id } }), prisma.student.findUnique({ where: { id: body.studentId } })]);
    if (!parent) throw notFound("Parent not found.");
    if (!student) throw unprocessable("Choose a valid student.", { studentId: "Student not found." });
    if (body.isPrimary) await prisma.parentStudent.updateMany({ where: { studentId: body.studentId }, data: { isPrimary: false } });
    await prisma.parentStudent.upsert({
      where: { parentId_studentId: { parentId: id, studentId: body.studentId } },
      create: { parentId: id, studentId: body.studentId, relationship: body.relationship, isPrimary: body.isPrimary },
      update: { relationship: body.relationship ?? undefined, isPrimary: body.isPrimary },
    });
    await audit(req, "PARENT_CHILD_LINKED", {
      entityType: "Parent",
      entityId: id,
      summary: `Linked ${fullName(student)} to parent ${fullName(parent)}`,
    });
    res.status(201).json({ message: "Child linked to parent." });
  }),
);

router.delete(
  "/parents/:id/students/:studentId",
  requirePermission("parents.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const studentId = validate(idParam, req.params.studentId);
    const result = await prisma.parentStudent.deleteMany({ where: { parentId: id, studentId } });
    if (result.count === 0) throw notFound("Parent-child link not found.");
    await audit(req, "PARENT_CHILD_UNLINKED", { entityType: "Parent", entityId: id, summary: `Unlinked student ${studentId} from parent ${id}` });
    res.json({ message: "Child unlinked.", ok: true });
  }),
);

router.delete(
  "/parents/:id",
  requirePermission("parents.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const parent = await prisma.parent.findUnique({ where: { id }, include: { user: true } });
    if (!parent) throw notFound("Parent not found.");
    await prisma.$transaction([
      ...(parent.userId ? [prisma.user.delete({ where: { id: parent.userId } })] : []),
      prisma.parent.delete({ where: { id } }),
    ]);
    await audit(req, "PARENT_DELETED", {
      entityType: "Parent",
      entityId: id,
      summary: `Deleted parent ${fullName(parent)}`,
    });
    res.json({ message: "Parent record deleted.", ok: true });
  }),
);

export default router;
