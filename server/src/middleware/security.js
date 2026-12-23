import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { config } from "../config.js";

function jsonMessage(message, code) {
  return { message, code };
}

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 900,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => config.isTest,
  message: jsonMessage("Too many requests. Please wait a moment and try again.", "RATE_LIMITED"),
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  skip: () => config.isTest,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}:${String(req.body?.identifier || req.body?.email || "").toLowerCase()}`,
  message: jsonMessage("Too many sign-in attempts. Please wait 15 minutes and try again.", "RATE_LIMITED"),
});

export const publicFormLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => config.isTest,
  message: jsonMessage("Too many submissions. Please wait a few minutes and try again.", "RATE_LIMITED"),
});

/**
 * CSRF hardening: the browser client sends a custom header on every request.
 * Cross-site forms cannot set custom headers, and cross-origin fetch requests
 * need an explicit CORS preflight that this API does not grant.
 */
export function requireClientHeader(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  if (req.get("x-requested-with") === "cais-web") return next();
  return res.status(403).json({
    message: "Request blocked for security reasons. Please reload the page and try again.",
    code: "CSRF_HEADER_MISSING",
  });
}

export function corsMiddleware(req, res, next) {
  const origin = req.get("origin");
  if (origin && config.corsOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,PUT,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type,X-Requested-With");
  }
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  next();
}
