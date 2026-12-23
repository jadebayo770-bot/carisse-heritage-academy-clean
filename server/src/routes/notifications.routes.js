import { Router } from "express";
import { prisma } from "../db.js";
import { asyncHandler, notFound } from "../lib/errors.js";
import { requireAuth, requirePermission } from "../lib/auth.js";
import { validate, idParam } from "../lib/validation.js";
import { z } from "zod";

const router = Router();
router.use(requireAuth, requirePermission("notifications.read"));

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit ?? "20", 10) || 20));
    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: "desc" }, take: limit }),
      prisma.notification.count({ where: { userId: req.user.id, readAt: null } }),
    ]);
    res.json({
      items: items.map((item) => ({ ...item, read: Boolean(item.readAt) })),
      unreadCount,
    });
  }),
);

router.post(
  "/read-all",
  asyncHandler(async (req, res) => {
    await prisma.notification.updateMany({ where: { userId: req.user.id, readAt: null }, data: { readAt: new Date() } });
    res.json({ ok: true, unreadCount: 0 });
  }),
);

router.post(
  "/:id/read",
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const result = await prisma.notification.updateMany({
      where: { id, userId: req.user.id },
      data: { readAt: new Date() },
    });
    if (result.count === 0) throw notFound("Notification not found.");
    const unreadCount = await prisma.notification.count({ where: { userId: req.user.id, readAt: null } });
    res.json({ ok: true, unreadCount });
  }),
);

export default router;
