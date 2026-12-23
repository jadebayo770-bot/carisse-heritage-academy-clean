import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { asyncHandler } from "../lib/errors.js";
import { nextReference } from "../lib/sequences.js";
import { validate } from "../lib/validation.js";
import { publicFormLimiter } from "../middleware/security.js";

const router = Router();

const enquirySchema = z.object({
  parentName: z.string().trim().min(2, "Please enter the parent or guardian's full name.").max(120),
  email: z.string().trim().toLowerCase().email("Please enter a valid email address.").max(160),
  phone: z
    .string()
    .trim()
    .max(30)
    .refine((value) => /^[+\d][\d\s().-]*$/.test(value) && value.replace(/\D/g, "").length >= 7, "Please enter a valid phone number with at least 7 digits."),
  studentName: z.string().trim().min(2, "Please enter the prospective student's name.").max(120),
  desiredClass: z.string().trim().min(2, "Please choose a class or select 'Not sure yet'.").max(60),
  message: z.string().trim().min(10, "Please write a short message of at least 10 characters.").max(2000),
  website: z.string().optional(),
});

const contactSchema = z.object({
  name: z.string().trim().min(2, "Please enter your full name.").max(120),
  email: z.string().trim().toLowerCase().email("Please enter a valid email address.").max(160),
  subject: z.string().trim().min(3, "Please enter a short subject for your message.").max(160),
  message: z.string().trim().min(10, "Please write a message of at least 10 characters.").max(2000),
  website: z.string().optional(),
});

router.get("/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

router.post(
  "/enquiries",
  publicFormLimiter,
  asyncHandler(async (req, res) => {
    const { website, ...data } = validate(enquirySchema, req.body);
    if (website) return res.status(400).json({ message: "Submission rejected.", code: "SPAM" });
    const reference = await nextReference("enquiry", "CAIS-ENQ");
    await prisma.enquiry.create({
      data: { reference, parentName: data.parentName, email: data.email, phone: data.phone, studentName: data.studentName, desiredClass: data.desiredClass, message: data.message },
    });
    res.status(201).json({
      reference,
      message: "Thank you. Your enquiry has been received by the school office.",
    });
  }),
);

router.post(
  "/contact-messages",
  publicFormLimiter,
  asyncHandler(async (req, res) => {
    const { website, ...data } = validate(contactSchema, req.body);
    if (website) return res.status(400).json({ message: "Submission rejected.", code: "SPAM" });
    const reference = await nextReference("message", "CAIS-MSG");
    await prisma.contactMessage.create({
      data: { reference, name: data.name, email: data.email, subject: data.subject, message: data.message },
    });
    res.status(201).json({
      reference,
      message: "Thank you. Your message has been received by the school office.",
    });
  }),
);

export default router;
