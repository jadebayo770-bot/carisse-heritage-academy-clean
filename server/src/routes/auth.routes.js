import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { config } from "../config.js";
import {
  clearSessionCookie,
  createSession,
  displayName,
  loadSessionUser,
  requireAuth,
  revokeSession,
  setSessionCookie,
  userInclude,
  userPayload,
} from "../lib/auth.js";
import { generateTempPassword, hashPassword, passwordProblem, randomToken, sha256, verifyPassword } from "../lib/crypto.js";
import { ApiError, asyncHandler, unauthorized } from "../lib/errors.js";
import { audit } from "../lib/audit.js";
import { validate } from "../lib/validation.js";
import { authLimiter } from "../middleware/security.js";
import { sendMail } from "../lib/mailer.js";

const router = Router();

const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Enter your email address.").max(160),
  password: z.string().min(1, "Enter your password.").max(200),
  remember: z.boolean().optional().default(false),
});

router.post(
  "/login",
  authLimiter,
  asyncHandler(async (req, res) => {
    const { identifier, password, remember } = validate(loginSchema, req.body);
    const email = identifier.toLowerCase();
    const user = await prisma.user.findUnique({ where: { email }, include: userInclude });
    if (!user) {
      // Perform a dummy hash comparison so response timing does not reveal registered emails.
      await verifyPassword(password, "$2a$12$C6UzMDM.H6dfI/f/IKcEeO7Xkq5R5v5Q5o5Q5o5Q5o5Q5o5Q5o5Qe");
      throw unauthorized("Email or password is incorrect.", "INVALID_CREDENTIALS");
    }
    const now = new Date();
    if (user.lockedUntil && user.lockedUntil.getTime() > now.getTime()) {
      const minutes = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60000);
      throw new ApiError(
        423,
        `This account is temporarily locked after several failed sign-in attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
        "ACCOUNT_LOCKED",
      );
    }
    const matches = await verifyPassword(password, user.passwordHash);
    if (!matches) {
      const attempts = user.failedLoginAttempts + 1;
      const lock = attempts >= config.lockout.maxAttempts;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: lock ? 0 : attempts,
          lockedUntil: lock ? new Date(Date.now() + config.lockout.minutes * 60000) : null,
        },
      });
      await audit(req, "LOGIN_FAILED", {
        entityType: "User",
        entityId: user.id,
        summary: `Failed sign-in attempt for ${email}`,
      });
      if (lock) {
        throw new ApiError(
          423,
          `Too many failed attempts. This account is locked for ${config.lockout.minutes} minutes.`,
          "ACCOUNT_LOCKED",
        );
      }
      throw unauthorized("Email or password is incorrect.", "INVALID_CREDENTIALS");
    }
    if (!user.isActive) {
      throw new ApiError(
        403,
        "This account has been deactivated. Please contact the school administrator.",
        "ACCOUNT_DISABLED",
      );
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: now },
    });
    const { token, expiresAt } = await createSession(user.id, req, remember);
    setSessionCookie(res, token, expiresAt);
    req.user = user;
    await audit(req, "LOGIN", {
      entityType: "User",
      entityId: user.id,
      summary: `${displayName(user)} signed in`,
    });
    res.json({ user: userPayload(user) });
  }),
);

router.post(
  "/logout",
  asyncHandler(async (req, res) => {
    const loaded = await loadSessionUser(req);
    await revokeSession(req.cookies?.[config.sessionCookieName]);
    clearSessionCookie(res);
    if (loaded?.user) {
      req.user = loaded.user;
      await audit(req, "LOGOUT", {
        entityType: "User",
        entityId: loaded.user.id,
        summary: `${displayName(loaded.user)} signed out`,
      });
    }
    res.json({ ok: true });
  }),
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ user: userPayload(req.user) });
  }),
);

const forgotSchema = z.object({
  identifier: z.string().trim().min(1, "Enter your email address.").max(160),
  portal: z.string().optional(),
});

router.post(
  "/forgot-password",
  authLimiter,
  asyncHandler(async (req, res) => {
    const { identifier, portal } = validate(forgotSchema, req.body);
    const email = identifier.toLowerCase();
    const user = await prisma.user.findUnique({ where: { email }, include: userInclude });
    const response = {
      message: "If an active account matches that email address, a password-reset link has been created. The link expires in 60 minutes.",
    };
    if (!user || !user.isActive) {
      return res.json(response);
    }
    const token = randomToken();
    await prisma.passwordResetToken.create({
      data: {
        tokenHash: sha256(token),
        userId: user.id,
        expiresAt: new Date(Date.now() + config.resetTokenMinutes * 60000),
      },
    });
    const portalPath =
      portal === "teacher" ? "/teacher/login" : portal === "admin" ? "/admin/login" : "/portal/login";
    const resetUrl = `${config.appUrl}/reset-password?token=${token}&portal=${encodeURIComponent(portal || "parent")}`;
    const mail = await sendMail({
      to: user.email,
      subject: "Password reset request",
      text: `Hello ${displayName(user)},\n\nA password reset was requested for your school portal account.\n\nOpen this link to choose a new password (valid for ${config.resetTokenMinutes} minutes):\n${resetUrl}\n\nIf you did not request this, you can ignore this email.\n\nSign-in page: ${config.appUrl}${portalPath}`,
    });
    await audit(req, "PASSWORD_RESET_REQUESTED", {
      entityType: "User",
      entityId: user.id,
      summary: `Password reset requested for ${email}`,
    });
    if (config.exposeResetLink) {
      // Development convenience only: NODE_ENV is not production and EXPOSE_RESET_LINK=true.
      response.resetUrl = resetUrl;
      response.emailSent = mail.sent;
    }
    res.json(response);
  }),
);

const resetSchema = z.object({
  token: z.string().trim().min(10, "Reset link is not valid."),
  password: z.string().min(1, "Enter a new password."),
});

router.post(
  "/reset-password",
  authLimiter,
  asyncHandler(async (req, res) => {
    const { token, password } = validate(resetSchema, req.body);
    const problem = passwordProblem(password);
    if (problem) throw new ApiError(422, problem, "VALIDATION_ERROR", { password: problem });
    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: sha256(token) },
      include: { user: true },
    });
    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
      throw new ApiError(400, "This reset link is invalid or has expired. Please request a new one.", "RESET_LINK_INVALID");
    }
    if (!record.user.isActive) {
      throw new ApiError(403, "This account is deactivated. Please contact the school administrator.", "ACCOUNT_DISABLED");
    }
    const passwordHash = await hashPassword(password);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash, mustChangePassword: false, failedLoginAttempts: 0, lockedUntil: null },
      }),
      prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      prisma.session.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await audit(req, "PASSWORD_RESET_COMPLETED", {
      entityType: "User",
      entityId: record.userId,
      summary: `Password reset completed for ${record.user.email}`,
    });
    res.json({ message: "Your password has been updated. You can now sign in with your new password." });
  }),
);

const changeSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password."),
  newPassword: z.string().min(1, "Enter a new password."),
});

router.post(
  "/change-password",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = validate(changeSchema, req.body);
    const matches = await verifyPassword(currentPassword, req.user.passwordHash);
    if (!matches) {
      throw new ApiError(422, "Your current password is incorrect.", "VALIDATION_ERROR", {
        currentPassword: "Your current password is incorrect.",
      });
    }
    const problem = passwordProblem(newPassword);
    if (problem) throw new ApiError(422, problem, "VALIDATION_ERROR", { newPassword: problem });
    if (currentPassword === newPassword) {
      throw new ApiError(422, "Choose a password that is different from your current password.", "VALIDATION_ERROR", {
        newPassword: "Choose a different password.",
      });
    }
    const passwordHash = await hashPassword(newPassword);
    await prisma.user.update({
      where: { id: req.user.id },
      data: { passwordHash, mustChangePassword: false },
    });
    // Sign out every other device but keep the current session.
    await prisma.session.updateMany({
      where: { userId: req.user.id, revokedAt: null, id: { not: req.session.id } },
      data: { revokedAt: new Date() },
    });
    await audit(req, "PASSWORD_CHANGED", {
      entityType: "User",
      entityId: req.user.id,
      summary: `${displayName(req.user)} changed their password`,
    });
    res.json({ message: "Your password has been changed." });
  }),
);

export default router;
