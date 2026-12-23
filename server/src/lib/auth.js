import { prisma } from "../db.js";
import { config } from "../config.js";
import { randomToken, sha256 } from "./crypto.js";
import { forbidden, unauthorized } from "./errors.js";

export function displayName(user) {
  const profile = user.teacher || user.parent;
  const first = user.firstName || profile?.firstName || "";
  const last = user.lastName || profile?.lastName || "";
  const full = `${first} ${last}`.trim();
  return full || user.email;
}

export function initialsOf(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function userPayload(user) {
  const permissions = user.role?.permissions?.map((entry) => entry.permission.key) ?? [];
  return {
    id: user.id,
    email: user.email,
    role: user.role.name,
    roleLabel: user.role.label,
    firstName: user.firstName || user.teacher?.firstName || user.parent?.firstName || null,
    lastName: user.lastName || user.teacher?.lastName || user.parent?.lastName || null,
    name: displayName(user),
    initials: initialsOf(displayName(user)),
    permissions,
    teacherId: user.teacher?.id ?? null,
    parentId: user.parent?.id ?? null,
    mustChangePassword: user.mustChangePassword,
    isActive: user.isActive,
  };
}

export const userInclude = {
  role: { include: { permissions: { include: { permission: true } } } },
  teacher: true,
  parent: true,
};

export async function createSession(userId, req, remember = false) {
  const token = randomToken();
  const ttlMs = (remember ? config.sessionRememberDays * 24 * 60 * 60 : config.sessionTtlHours * 60 * 60) * 1000;
  const expiresAt = new Date(Date.now() + ttlMs);
  await prisma.session.create({
    data: {
      tokenHash: sha256(token),
      userId,
      expiresAt,
      ipAddress: req.ip?.slice(0, 60) ?? null,
      userAgent: req.get("user-agent")?.slice(0, 255) ?? null,
    },
  });
  return { token, expiresAt };
}

export function sessionCookieOptions(expiresAt) {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: config.cookieSecure,
    expires: expiresAt,
    path: "/",
  };
}

export function setSessionCookie(res, token, expiresAt) {
  res.cookie(config.sessionCookieName, token, sessionCookieOptions(expiresAt));
}

export function clearSessionCookie(res) {
  res.clearCookie(config.sessionCookieName, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.cookieSecure,
    path: "/",
  });
}

export async function revokeSession(token) {
  if (!token) return;
  await prisma.session.updateMany({
    where: { tokenHash: sha256(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/** Loads the signed-in user from the session cookie, or returns null. */
export async function loadSessionUser(req) {
  const token = req.cookies?.[config.sessionCookieName];
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: { include: userInclude } },
  });
  if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) return null;
  if (!session.user.isActive) return { disabled: true, session };
  // Refresh lastUsedAt at most once every ten minutes to avoid a write per request.
  if (Date.now() - session.lastUsedAt.getTime() > 10 * 60 * 1000) {
    prisma.session
      .update({ where: { id: session.id }, data: { lastUsedAt: new Date() } })
      .catch(() => {});
  }
  return { user: session.user, session };
}

export async function requireAuth(req, res, next) {
  try {
    const result = await loadSessionUser(req);
    if (!result) throw unauthorized("Please sign in to continue.");
    if (result.disabled) {
      throw forbidden("This account has been deactivated. Please contact the school administrator.", "ACCOUNT_DISABLED");
    }
    req.user = result.user;
    req.session = result.session;
    req.permissions = new Set(result.user.role.permissions.map((entry) => entry.permission.key));
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role.name)) {
      return next(forbidden("This area is not available for your account type.", "WRONG_ROLE"));
    }
    next();
  };
}

export function requirePermission(...permissions) {
  return (req, res, next) => {
    if (!req.user) return next(unauthorized());
    const allowed = permissions.every((permission) => req.permissions.has(permission));
    if (!allowed) return next(forbidden());
    next();
  };
}
