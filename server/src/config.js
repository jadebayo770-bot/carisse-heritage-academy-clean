import "dotenv/config";

const env = process.env;

function bool(value, fallback = false) {
  if (value === undefined || value === "") return fallback;
  return value === "true" || value === "1";
}

function int(value, fallback) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const nodeEnv = env.NODE_ENV || "development";
const isProd = nodeEnv === "production";
const isTest = nodeEnv === "test";

export const config = {
  nodeEnv,
  isProd,
  isTest,
  port: int(env.PORT, 4000),
  appUrl: (env.APP_URL || "http://localhost:5173").replace(/\/+$/, ""),
  databaseUrl: env.DATABASE_URL || "",
  sessionCookieName: env.SESSION_COOKIE_NAME || "cais_session",
  sessionTtlHours: int(env.SESSION_TTL_HOURS, 8),
  sessionRememberDays: int(env.SESSION_REMEMBER_DAYS, 30),
  cookieSecure: bool(env.COOKIE_SECURE, isProd),
  trustProxy: int(env.TRUST_PROXY, 1),
  exposeResetLink: bool(env.EXPOSE_RESET_LINK, !isProd) && !isProd,
  logLevel: env.LOG_LEVEL || (isTest ? "silent" : "info"),
  corsOrigins: (env.CORS_ORIGINS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
  seedAdmin: {
    email: env.SEED_ADMIN_EMAIL || "admin@school.test",
    password: env.SEED_ADMIN_PASSWORD || "",
    firstName: env.SEED_ADMIN_FIRST_NAME || "School",
    lastName: env.SEED_ADMIN_LAST_NAME || "Administrator",
  },
  seedDemoData: bool(env.SEED_DEMO_DATA, false),
  smtp: {
    host: env.SMTP_HOST || "",
    port: int(env.SMTP_PORT, 587),
    secure: bool(env.SMTP_SECURE, false),
    user: env.SMTP_USER || "",
    pass: env.SMTP_PASS || "",
    from: env.MAIL_FROM || "School Portal <no-reply@example.com>",
  },
  lockout: {
    maxAttempts: 5,
    minutes: 15,
  },
  resetTokenMinutes: 60,
};

export function assertProductionConfig() {
  if (!config.isProd) return;
  const problems = [];
  if (!config.databaseUrl) problems.push("DATABASE_URL is not set");
  if (!config.cookieSecure) problems.push("COOKIE_SECURE must be true in production");
  if (config.corsOrigins.some((origin) => origin === "*")) problems.push("CORS_ORIGINS must not contain *");
  if (problems.length > 0) {
    throw new Error(`Invalid production configuration: ${problems.join("; ")}`);
  }
}
