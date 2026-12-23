import nodemailer from "nodemailer";
import { config } from "../config.js";
import { logger } from "./logger.js";

let transporter = null;

function getTransporter() {
  if (!config.smtp.host) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    });
  }
  return transporter;
}

export function mailConfigured() {
  return Boolean(config.smtp.host);
}

/**
 * Sends an email when SMTP is configured. Otherwise writes the message to the
 * server log so administrators can still retrieve password-reset links.
 */
export async function sendMail({ to, subject, text }) {
  const mailer = getTransporter();
  if (!mailer) {
    logger.warn({ to, subject, text }, "SMTP is not configured; email printed to log only");
    return { sent: false };
  }
  try {
    await mailer.sendMail({ from: config.smtp.from, to, subject, text });
    return { sent: true };
  } catch (error) {
    logger.error({ err: error, to, subject }, "Email delivery failed");
    return { sent: false };
  }
}
