import { z } from "zod";
import { unprocessable } from "./errors.js";

/** Validates data with a zod schema and throws a 422 ApiError with field messages. */
export function validate(schema, data) {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const fields = {};
  for (const issue of result.error.issues) {
    const key = issue.path.length ? issue.path.join(".") : "_form";
    if (!fields[key]) fields[key] = issue.message;
  }
  throw unprocessable("Please check the highlighted fields and try again.", fields);
}

export const idParam = z.coerce.number().int().positive();

export const emailSchema = z
  .string({ error: "Please enter a valid email address." })
  .trim()
  .toLowerCase()
  .max(160)
  .email("Please enter a valid email address.");

export const optionalString = (max = 200) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => (value === "" || value == null ? null : value));

export const requiredString = (label, min = 1, max = 200) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(min, `${label} must be at least ${min} characters.`)
    .max(max, `${label} must be ${max} characters or fewer.`);

export const optionalEmail = z
  .union([z.literal(""), z.null(), z.string().trim().toLowerCase().email("Enter a valid email address.").max(160)])
  .optional()
  .transform((value) => (value ? value : null));

export const phoneSchema = z
  .string()
  .trim()
  .max(30)
  .refine((value) => value === "" || /^[+\d][\d\s().-]{5,}$/.test(value), "Enter a valid phone number.")
  .optional()
  .nullable()
  .transform((value) => (value === "" || value == null ? null : value));

export const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date as YYYY-MM-DD.")
  .refine((value) => !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime()), "Enter a valid date.");

export const genderSchema = z.enum(["MALE", "FEMALE"], { error: "Select a gender." });

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password must be 128 characters or fewer.")
  .refine((value) => /[A-Za-z]/.test(value) && /[0-9]/.test(value), "Password must include at least one letter and one number.");

export const moneySchema = z.coerce
  .number({ error: "Enter a valid amount." })
  .finite("Enter a valid amount.")
  .min(0, "Amount cannot be negative.")
  .max(99999999, "Amount is too large.");

export const scoreSchema = z
  .union([z.literal(""), z.null(), z.coerce.number().finite()])
  .optional()
  .transform((value) => (value === "" || value == null ? null : Number(value)));
