import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { requirePermission } from "../../lib/auth.js";
import { asyncHandler, notFound, unprocessable } from "../../lib/errors.js";
import { validate, idParam, optionalString, requiredString, dateOnlySchema } from "../../lib/validation.js";
import { paginationFrom, paginated } from "../../lib/pagination.js";
import { formatDateOnly, isTime, toDateOnly, todayDateOnly } from "../../lib/time.js";
import { audit } from "../../lib/audit.js";
import { notifyRoles, notifyUsers } from "../../lib/notifications.js";
import { fullName } from "../../services/summaries.js";

const router = Router();

/* ------------------------------------------------------------ announcements */

function announcementRow(item) {
  return {
    id: item.id,
    title: item.title,
    body: item.body,
    audience: item.audience,
    tag: item.tag || "General",
    isPinned: item.isPinned,
    status: item.status,
    publishedAt: item.publishedAt,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    author: item.createdBy ? fullName(item.createdBy) || item.createdBy.email : null,
  };
}

router.get(
  "/announcements",
  requirePermission("announcements.read"),
  asyncHandler(async (req, res) => {
    const { page, pageSize, skip, take } = paginationFrom(req.query, 10);
    const status = ["DRAFT", "PUBLISHED", "ARCHIVED"].includes(String(req.query.status ?? "")) ? String(req.query.status) : null;
    const search = String(req.query.search ?? "").trim();
    const where = {
      ...(status ? { status } : {}),
      ...(search ? { OR: [{ title: { contains: search, mode: "insensitive" } }, { body: { contains: search, mode: "insensitive" } }] } : {}),
    };
    const [total, items] = await Promise.all([
      prisma.announcement.count({ where }),
      prisma.announcement.findMany({ where, include: { createdBy: true }, orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }], skip, take }),
    ]);
    res.json(paginated(items.map(announcementRow), total, { page, pageSize }));
  }),
);

const announcementSchema = z.object({
  title: requiredString("Title", 3, 160),
  body: requiredString("Message", 3, 5000),
  audience: z.enum(["ALL", "TEACHERS", "PARENTS"], { error: "Choose an audience." }).default("ALL"),
  tag: optionalString(40),
  isPinned: z.boolean().optional().default(false),
  publish: z.boolean().optional().default(false),
});

async function announcePublication(announcement) {
  const payload = { type: "ANNOUNCEMENT", title: announcement.title, body: announcement.body.slice(0, 180), link: "/portal/dashboard" };
  if (announcement.audience === "TEACHERS") {
    await notifyRoles(["TEACHER"], { ...payload, link: "/teacher/dashboard" });
  } else if (announcement.audience === "PARENTS") {
    await notifyRoles(["PARENT"], payload);
  } else {
    await notifyRoles(["TEACHER"], { ...payload, link: "/teacher/dashboard" });
    await notifyRoles(["PARENT"], payload);
  }
}

router.post(
  "/announcements",
  requirePermission("announcements.write"),
  asyncHandler(async (req, res) => {
    const body = validate(announcementSchema, req.body);
    const created = await prisma.announcement.create({
      data: {
        title: body.title,
        body: body.body,
        audience: body.audience,
        tag: body.tag || "General",
        isPinned: body.isPinned,
        status: body.publish ? "PUBLISHED" : "DRAFT",
        publishedAt: body.publish ? new Date() : null,
        createdById: req.user.id,
      },
      include: { createdBy: true },
    });
    if (body.publish) await announcePublication(created);
    await audit(req, body.publish ? "ANNOUNCEMENT_PUBLISHED" : "ANNOUNCEMENT_CREATED", {
      entityType: "Announcement",
      entityId: created.id,
      summary: `${body.publish ? "Published" : "Drafted"} announcement "${created.title}" for ${created.audience}`,
    });
    res.status(201).json({ message: body.publish ? "Announcement published." : "Announcement saved as draft.", item: announcementRow(created) });
  }),
);

const announcementUpdateSchema = announcementSchema.omit({ publish: true }).partial();

router.patch(
  "/announcements/:id",
  requirePermission("announcements.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const body = validate(announcementUpdateSchema, req.body);
    const existing = await prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw notFound("Announcement not found.");
    const updated = await prisma.announcement.update({
      where: { id },
      data: {
        title: body.title ?? undefined,
        body: body.body ?? undefined,
        audience: body.audience ?? undefined,
        tag: body.tag === undefined ? undefined : body.tag,
        isPinned: body.isPinned ?? undefined,
      },
      include: { createdBy: true },
    });
    await audit(req, "ANNOUNCEMENT_UPDATED", { entityType: "Announcement", entityId: id, summary: `Updated announcement "${updated.title}"` });
    res.json({ message: "Announcement updated.", item: announcementRow(updated) });
  }),
);

router.post(
  "/announcements/:id/publish",
  requirePermission("announcements.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const existing = await prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw notFound("Announcement not found.");
    if (existing.status === "PUBLISHED") throw unprocessable("This announcement is already published.", { status: "Already published." });
    const updated = await prisma.announcement.update({ where: { id }, data: { status: "PUBLISHED", publishedAt: new Date() }, include: { createdBy: true } });
    await announcePublication(updated);
    await audit(req, "ANNOUNCEMENT_PUBLISHED", { entityType: "Announcement", entityId: id, summary: `Published announcement "${updated.title}" for ${updated.audience}` });
    res.json({ message: "Announcement published.", item: announcementRow(updated) });
  }),
);

router.post(
  "/announcements/:id/unpublish",
  requirePermission("announcements.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const existing = await prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw notFound("Announcement not found.");
    const updated = await prisma.announcement.update({ where: { id }, data: { status: "ARCHIVED", publishedAt: null }, include: { createdBy: true } });
    await audit(req, "ANNOUNCEMENT_UNPUBLISHED", { entityType: "Announcement", entityId: id, summary: `Unpublished announcement "${updated.title}"` });
    res.json({ message: "Announcement unpublished and archived.", item: announcementRow(updated) });
  }),
);

router.delete(
  "/announcements/:id",
  requirePermission("announcements.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const existing = await prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw notFound("Announcement not found.");
    await prisma.announcement.delete({ where: { id } });
    await audit(req, "ANNOUNCEMENT_DELETED", { entityType: "Announcement", entityId: id, summary: `Deleted announcement "${existing.title}"` });
    res.json({ message: "Announcement deleted.", ok: true });
  }),
);

/* ------------------------------------------------------------ events */

const EVENT_TYPES = ["EVENT", "HOLIDAY", "EXAM", "MEETING", "TERM"];

function eventRow(item) {
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    location: item.location,
    startDate: formatDateOnly(item.startDate),
    endDate: formatDateOnly(item.endDate),
    startTime: item.startTime,
    type: item.type,
    audience: item.audience,
    createdAt: item.createdAt,
  };
}

router.get(
  "/events",
  requirePermission("events.read"),
  asyncHandler(async (req, res) => {
    const items = await prisma.event.findMany({ orderBy: [{ startDate: "asc" }, { startTime: "asc" }] });
    res.json({ items: items.map(eventRow) });
  }),
);

const eventSchema = z.object({
  title: requiredString("Title", 3, 160),
  description: optionalString(1000),
  location: optionalString(160),
  startDate: dateOnlySchema,
  endDate: z.union([z.literal(""), dateOnlySchema]).optional().nullable(),
  startTime: z.union([z.literal(""), z.string().refine(isTime, "Use HH:MM.")]).optional().nullable(),
  type: z.enum(EVENT_TYPES).default("EVENT"),
  audience: z.enum(["ALL", "TEACHERS", "PARENTS"]).default("ALL"),
});

function validateEventDates(body) {
  const fields = {};
  if (body.endDate && toDateOnly(body.endDate) < toDateOnly(body.startDate)) fields.endDate = "End date cannot be before the start date.";
  if (Object.keys(fields).length) throw unprocessable("Please check the event dates.", fields);
}

router.post(
  "/events",
  requirePermission("events.write"),
  asyncHandler(async (req, res) => {
    const body = validate(eventSchema, req.body);
    validateEventDates(body);
    const created = await prisma.event.create({
      data: {
        title: body.title,
        description: body.description,
        location: body.location,
        startDate: toDateOnly(body.startDate),
        endDate: body.endDate ? toDateOnly(body.endDate) : null,
        startTime: body.startTime || null,
        type: body.type,
        audience: body.audience,
        createdById: req.user.id,
      },
    });
    await audit(req, "EVENT_CREATED", { entityType: "Event", entityId: created.id, summary: `Added calendar event "${created.title}" on ${body.startDate}` });
    res.status(201).json({ message: "Event added to the school calendar.", item: eventRow(created) });
  }),
);

const eventUpdateSchema = eventSchema.partial();

router.patch(
  "/events/:id",
  requirePermission("events.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const body = validate(eventUpdateSchema, req.body);
    const existing = await prisma.event.findUnique({ where: { id } });
    if (!existing) throw notFound("Event not found.");
    const next = {
      startDate: body.startDate ?? formatDateOnly(existing.startDate),
      endDate: body.endDate === undefined ? formatDateOnly(existing.endDate) : body.endDate || null,
    };
    if (next.endDate && toDateOnly(next.endDate) < toDateOnly(next.startDate)) {
      throw unprocessable("End date cannot be before the start date.", { endDate: "End date cannot be before the start date." });
    }
    const updated = await prisma.event.update({
      where: { id },
      data: {
        title: body.title ?? undefined,
        description: body.description === undefined ? undefined : body.description,
        location: body.location === undefined ? undefined : body.location,
        startDate: body.startDate ? toDateOnly(body.startDate) : undefined,
        endDate: body.endDate === undefined ? undefined : body.endDate ? toDateOnly(body.endDate) : null,
        startTime: body.startTime === undefined ? undefined : body.startTime || null,
        type: body.type ?? undefined,
        audience: body.audience ?? undefined,
      },
    });
    await audit(req, "EVENT_UPDATED", { entityType: "Event", entityId: id, summary: `Updated calendar event "${updated.title}"` });
    res.json({ message: "Event updated.", item: eventRow(updated) });
  }),
);

router.delete(
  "/events/:id",
  requirePermission("events.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const existing = await prisma.event.findUnique({ where: { id } });
    if (!existing) throw notFound("Event not found.");
    await prisma.event.delete({ where: { id } });
    await audit(req, "EVENT_DELETED", { entityType: "Event", entityId: id, summary: `Deleted calendar event "${existing.title}"` });
    res.json({ message: "Event deleted.", ok: true });
  }),
);

/* ------------------------------------------------------------ enquiries & messages */

const inboxSchema = z.enum(["NEW", "CONTACTED", "CLOSED"]);

router.get(
  "/enquiries",
  requirePermission("messages.read"),
  asyncHandler(async (req, res) => {
    const { page, pageSize, skip, take } = paginationFrom(req.query, 10);
    const status = inboxSchema.safeParse(req.query.status).success ? String(req.query.status) : null;
    const search = String(req.query.search ?? "").trim();
    const where = {
      ...(status ? { status } : {}),
      ...(search
        ? { OR: [{ reference: { contains: search, mode: "insensitive" } }, { parentName: { contains: search, mode: "insensitive" } }, { studentName: { contains: search, mode: "insensitive" } }, { email: { contains: search, mode: "insensitive" } }] }
        : {}),
    };
    const [total, items, newCount] = await Promise.all([
      prisma.enquiry.count({ where }),
      prisma.enquiry.findMany({ where, orderBy: { createdAt: "desc" }, skip, take }),
      prisma.enquiry.count({ where: { status: "NEW" } }),
    ]);
    res.json({ ...paginated(items, total, { page, pageSize }), newCount });
  }),
);

router.patch(
  "/enquiries/:id",
  requirePermission("messages.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const { status } = validate(z.object({ status: inboxSchema }), req.body);
    const existing = await prisma.enquiry.findUnique({ where: { id } });
    if (!existing) throw notFound("Enquiry not found.");
    const updated = await prisma.enquiry.update({ where: { id }, data: { status } });
    await audit(req, "ENQUIRY_UPDATED", { entityType: "Enquiry", entityId: id, summary: `Enquiry ${existing.reference} marked ${status}` });
    res.json({ message: "Enquiry status updated.", item: updated });
  }),
);

router.get(
  "/contact-messages",
  requirePermission("messages.read"),
  asyncHandler(async (req, res) => {
    const { page, pageSize, skip, take } = paginationFrom(req.query, 10);
    const status = inboxSchema.safeParse(req.query.status).success ? String(req.query.status) : null;
    const search = String(req.query.search ?? "").trim();
    const where = {
      ...(status ? { status } : {}),
      ...(search
        ? { OR: [{ reference: { contains: search, mode: "insensitive" } }, { name: { contains: search, mode: "insensitive" } }, { email: { contains: search, mode: "insensitive" } }, { subject: { contains: search, mode: "insensitive" } }] }
        : {}),
    };
    const [total, items, newCount] = await Promise.all([
      prisma.contactMessage.count({ where }),
      prisma.contactMessage.findMany({ where, orderBy: { createdAt: "desc" }, skip, take }),
      prisma.contactMessage.count({ where: { status: "NEW" } }),
    ]);
    res.json({ ...paginated(items, total, { page, pageSize }), newCount });
  }),
);

router.patch(
  "/contact-messages/:id",
  requirePermission("messages.write"),
  asyncHandler(async (req, res) => {
    const id = validate(idParam, req.params.id);
    const { status } = validate(z.object({ status: inboxSchema }), req.body);
    const existing = await prisma.contactMessage.findUnique({ where: { id } });
    if (!existing) throw notFound("Message not found.");
    const updated = await prisma.contactMessage.update({ where: { id }, data: { status } });
    await audit(req, "CONTACT_MESSAGE_UPDATED", { entityType: "ContactMessage", entityId: id, summary: `Message ${existing.reference} marked ${status}` });
    res.json({ message: "Message status updated.", item: updated });
  }),
);

export default router;
