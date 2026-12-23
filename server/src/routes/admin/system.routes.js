import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { requirePermission } from "../../lib/auth.js";
import { asyncHandler, conflict, notFound, unprocessable } from "../../lib/errors.js";
import { validate, idParam, emailSchema, requiredString } from "../../lib/validation.js";
import { paginationFrom, paginated } from "../../lib/pagination.js";
import { audit } from "../../lib/audit.js";
import { generateTempPassword, hashPassword, passwordProblem } from "../../lib/crypto.js";
import { nextReference } from "../../lib/sequences.js";
import { fullName } from "../../services/summaries.js";

const router = Router();

function userRow(user) {
  const profile = user.teacher || user.parent;
  const name = fullName(user) || fullName(profile) || user.email;
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName || profile?.firstName || null,
    lastName: user.lastName || profile?.lastName || null,
    name,
    role: user.role.name,
    roleLabel: user.role.label,
    isActive: user.isActive,
    mustChangePassword: user.mustChangePassword,
    failedLoginAttempts: user.failedLoginAttempts,
    lockedUntil: user.lockedUntil,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    profile: user.teacher
      ? { type: "teacher", id: user.teacher.id, reference: user.teacher.staffNumber }
      : user.parent
        ? { type: "parent", id: user.parent.id, reference: `Parent #${user.parent.id}` }
        : null,
  };
}

router.get(
  "/users",
  requirePermission("users.read"),
  asyncHandler(async (req, res) => {
    const { page, pageSize, skip, take } = paginationFrom(req.query, 10);
    const search = String(req.query.search ?? "").trim();
    const role = ["ADMIN", "TEACHER", "PARENT"].includes(String(req.query.role ?? "")) ? String(req.query.role) : null;
    const active = req.query.isActive === "true" ? true : req.query.isActive === "false" ? false : null;
    const where = {
      ...(role ? { role: { name: role } } : {}),
      ...(active !== null ? { isActive: active } : {}),
      ...(search
        ? {
            OR: [
              { email: { contains: search, mode: "insensitive" } },
              { firstName: { contains: search, mode: "insensitive" } },
              { lastName: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        include: { role: true, teacher: true, parent: true },
        orderBy: [{ role: { name: "asc" } }, { email: "asc" }],
        skip,
        take,
      }),
    ]);
    res.json(paginated(users.map(userRow), total, { page, pageSize }));
  }),
);

const createUserSchema = z.object({
  firstName: requiredString("First name", 2, 80),
  lastName: requiredString("Last name", 2, 80),
  email: emailSchema,
  roleName: z.enum(["ADMIN", "TEACHER", "PARENT"], { error: "Choose a role." }),
  password: z.union([z.literal(""), z.string()]).optional().nullable(),
});

router.post(
  "/users",
  requirePermission("users.write"),
  asyncHandler(async (req, res) => {
    const body = validate(createUserSchema, req.body);
    if (body.password) {
      const problem = passwordProblem(body.password);
      if (problem) throw unprocessable(problem, { password: problem });
    }
    if (await prisma.user.findUnique({ where: { email: body.email } })) {
      throw conflict("An account with this email address already exists.", "DUPLICATE_EMAIL", { email: "This email already has an account." });
    }
    if (body.roleName === "TEACHER" && (await prisma.teacher.findUnique({ where: { email: body.email } }))) {
      throw conflict("A teacher profile with this email address already exists.", "DUPLICATE_EMAIL", { email: "This email already belongs to a teacher profile." });
    }
    if (body.roleName === "PARENT" && (await prisma.parent.findUnique({ where: { email: body.email } }))) {
      throw conflict("A parent profile with this email address already exists.", "DUPLICATE_EMAIL", { email: "This email already belongs to a parent profile." });
    }
    const role = await prisma.role.findUnique({ where: { name: body.roleName } });
    if (!role) throw unprocessable("Roles are not configured. Run the database seed.", { roleName: "Missing role." });
    const temporaryPassword = body.password ? null : generateTempPassword();
    const passwordHash = await hashPassword(body.password || temporaryPassword);
    const staffNumber = body.roleName === "TEACHER" ? await nextReference("staff", "STF", 5) : null;
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: body.email,
          firstName: body.firstName,
          lastName: body.lastName,
          passwordHash,
          roleId: role.id,
          mustChangePassword: true,
        },
        include: { role: true, teacher: true, parent: true },
      });
      if (body.roleName === "TEACHER") {
        const teacher = await tx.teacher.create({
          data: { staffNumber, firstName: body.firstName, lastName: body.lastName, email: body.email, userId: user.id },
        });
        user.teacher = teacher;
      } else if (body.roleName === "PARENT") {
        const parent = await tx.parent.create({
          data: { firstName: body.firstName, lastName: body.lastName, email: body.email, userId: user.id },
        });
        user.parent = parent;
      }
      return user;
    });
    await audit(req, "ACCOUNT_CREATED", {
      entityType: "User",
      entityId: created.id,
      summary: `Created ${created.role.label} account for ${created.email}`,
    });
    res.status(201).json({
      message: `${created.role.label} account created.`,
      user: userRow(created),
      temporaryPassword,
    });
  }),
);

const userUpdateSchema = z.object({ isActive: z.boolean() });

router.patch(
  "/users/:id",
  requirePermission("users.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const { isActive } = validate(userUpdateSchema, req.body);
    const user = await prisma.user.findUnique({ where: { id }, include: { role: true, teacher: true, parent: true } });
    if (!user) throw notFound("User account not found.");
    if (user.id === req.user.id && !isActive) {
      throw unprocessable("You cannot deactivate your own account.", { isActive: "You cannot deactivate your own account." });
    }
    if (!isActive && user.role.name === "ADMIN") {
      const otherAdmins = await prisma.user.count({ where: { isActive: true, role: { name: "ADMIN" }, id: { not: id } } });
      if (otherAdmins === 0) throw conflict("At least one active administrator account must remain.", "LAST_ADMIN");
    }
    await prisma.$transaction([
      prisma.user.update({ where: { id }, data: { isActive } }),
      ...(user.teacher ? [prisma.teacher.update({ where: { id: user.teacher.id }, data: { isActive } })] : []),
      ...(isActive ? [] : [prisma.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } })]),
    ]);
    await audit(req, isActive ? "ACCOUNT_ACTIVATED" : "ACCOUNT_DEACTIVATED", {
      entityType: "User",
      entityId: id,
      summary: `${isActive ? "Activated" : "Deactivated"} account ${user.email} (${user.role.label})`,
    });
    res.json({ message: isActive ? "Account activated." : "Account deactivated. Active sessions were signed out.", isActive });
  }),
);

const resetSchema = z.object({ password: z.union([z.literal(""), z.string()]).optional().nullable() });

router.post(
  "/users/:id/reset-password",
  requirePermission("users.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const body = validate(resetSchema, req.body ?? {});
    if (body.password) {
      const problem = passwordProblem(body.password);
      if (problem) throw unprocessable(problem, { password: problem });
    }
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) throw notFound("User account not found.");
    const temporaryPassword = body.password ? null : generateTempPassword();
    const passwordHash = await hashPassword(body.password || temporaryPassword);
    await prisma.$transaction([
      prisma.user.update({
        where: { id },
        data: { passwordHash, mustChangePassword: true, failedLoginAttempts: 0, lockedUntil: null },
      }),
      prisma.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
      prisma.passwordResetToken.updateMany({ where: { userId: id, usedAt: null }, data: { usedAt: new Date() } }),
    ]);
    await audit(req, "ADMIN_PASSWORD_RESET", { entityType: "User", entityId: id, summary: `Administrator reset the password for ${user.email}` });
    res.json({
      message: body.password ? "Password updated. The user must change it at next sign-in." : "Temporary password generated. Share it securely; the user must change it at next sign-in.",
      temporaryPassword,
    });
  }),
);

router.post(
  "/users/:id/unlock",
  requirePermission("users.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) throw notFound("User account not found.");
    await prisma.user.update({ where: { id }, data: { failedLoginAttempts: 0, lockedUntil: null } });
    await audit(req, "ACCOUNT_UNLOCKED", { entityType: "User", entityId: id, summary: `Unlocked account ${user.email}` });
    res.json({ message: "Account unlocked." });
  }),
);

router.get(
  "/roles",
  requirePermission("users.read"),
  asyncHandler(async (req, res) => {
    const roles = await prisma.role.findMany({
      include: { permissions: { include: { permission: true } }, _count: { select: { users: true } } },
      orderBy: { id: "asc" },
    });
    res.json({
      items: roles.map((role) => ({
        id: role.id,
        name: role.name,
        label: role.label,
        description: role.description,
        users: role._count.users,
        permissions: role.permissions
          .map((entry) => ({ key: entry.permission.key, label: entry.permission.label, category: entry.permission.category }))
          .sort((a, b) => a.category.localeCompare(b.category) || a.key.localeCompare(b.key)),
      })),
    });
  }),
);

router.get(
  "/audit-logs",
  requirePermission("audit.read"),
  asyncHandler(async (req, res) => {
    const { page, pageSize, skip, take } = paginationFrom(req.query, 15);
    const search = String(req.query.search ?? "").trim();
    const action = String(req.query.action ?? "").trim();
    const where = {
      ...(action ? { action } : {}),
      ...(search ? { OR: [{ summary: { contains: search, mode: "insensitive" } }, { actor: { email: { contains: search, mode: "insensitive" } } }] } : {}),
    };
    const [total, logs] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({ where, include: { actor: true }, orderBy: { createdAt: "desc" }, skip, take }),
    ]);
    res.json(
      paginated(
        logs.map((log) => ({
          id: log.id,
          action: log.action,
          entityType: log.entityType,
          entityId: log.entityId,
          summary: log.summary,
          metadata: log.metadata,
          actor: log.actor ? fullName(log.actor) || log.actor.email : "System",
          actorEmail: log.actor?.email ?? null,
          ipAddress: log.ipAddress,
          createdAt: log.createdAt,
        })),
        total,
        { page, pageSize },
      ),
    );
  }),
);

export default router;
