import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { pinoHttp } from "pino-http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "./config.js";
import { logger } from "./lib/logger.js";
import { ApiError } from "./lib/errors.js";
import { apiLimiter, corsMiddleware, requireClientHeader } from "./middleware/security.js";
import authRoutes from "./routes/auth.routes.js";
import publicRoutes from "./routes/public.routes.js";
import notificationRoutes from "./routes/notifications.routes.js";
import parentRoutes from "./routes/parent.routes.js";
import teacherRoutes from "./routes/teacher.routes.js";
import adminRoutes from "./routes/admin/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "../..");
const distDir = path.join(projectRoot, "dist");

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);

  app.use(
    pinoHttp({
      logger,
      autoLogging: config.isTest
        ? false
        : {
            ignore: (req) => req.url === "/api/health",
          },
      customLogLevel: (req, res, error) => {
        if (error || res.statusCode >= 500) return "error";
        if (res.statusCode >= 400) return "warn";
        return "info";
      },
      serializers: {
        req: (req) => ({ method: req.method, url: req.url }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    }),
  );

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "blob:"],
          fontSrc: ["'self'", "data:"],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'self'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      hsts: config.isProd ? { maxAge: 15552000, includeSubDomains: true } : false,
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    }),
  );
  app.use(corsMiddleware);
  app.use(express.json({ limit: "1.5mb" }));
  app.use(express.urlencoded({ extended: false, limit: "1.5mb" }));
  app.use(cookieParser());

  // Lightweight health check for load balancers and uptime monitors.
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
  });

  // API routes. Every request must carry the custom client header (CSRF hardening).
  app.use("/api", requireClientHeader, apiLimiter);
  app.use("/api/auth", authRoutes);
  app.use("/api/public", publicRoutes);
  app.use("/api/notifications", notificationRoutes);
  app.use("/api/parent", parentRoutes);
  app.use("/api/teacher", teacherRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api", (req, res) => {
    res.status(404).json({ message: "API route not found.", code: "NOT_FOUND" });
  });

  // In production the Express server also serves the built React application.
  if (fs.existsSync(distDir)) {
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: "1h",
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          }
        },
      }),
    );
    app.get(/^\/(?!api(?:\/|$)).*/, (req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else if (config.isProd) {
    app.get("/", (req, res) => {
      res.status(503).type("text/plain").send("Frontend build not found. Run `npm run build` before starting the server.");
    });
  }

  // 404 for anything else
  app.use((req, res) => {
    res.status(404).json({ message: "Not found.", code: "NOT_FOUND" });
  });

  // Central error handler
  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof ApiError) {
      return res.status(error.status).json({
        message: error.message,
        code: error.code,
        ...(error.fields ? { fields: error.fields } : {}),
      });
    }
    if (error?.type === "entity.parse.failed" || (error instanceof SyntaxError && error.status === 400)) {
      return res.status(400).json({ message: "The request body is not valid JSON.", code: "BAD_JSON" });
    }
    if (error?.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ message: "The uploaded file is too large. The maximum size is 2 MB.", code: "FILE_TOO_LARGE" });
    }
    if (error?.name === "MulterError") {
      return res.status(400).json({ message: "The upload could not be processed. Attach one CSV file.", code: "UPLOAD_ERROR" });
    }
    if (error?.code === "P2002") {
      return res.status(409).json({ message: "A record with these details already exists.", code: "DUPLICATE_RECORD" });
    }
    if (error?.code === "P2003") {
      return res.status(409).json({ message: "This action conflicts with related records. Remove or change the related records first.", code: "RELATED_RECORDS" });
    }
    if (error?.code === "P2025") {
      return res.status(404).json({ message: "The requested record was not found.", code: "NOT_FOUND" });
    }
    if (error?.code === "P2000") {
      return res.status(400).json({ message: "One of the values is too long for its field.", code: "VALUE_TOO_LONG" });
    }
    if (error?.code === "P2024" || error?.code === "P1001" || error?.code === "P1002" || error?.code === "P1017") {
      logger.error({ err: error }, "Database unavailable");
      return res.status(503).json({ message: "The database is temporarily unavailable. Please try again shortly.", code: "DATABASE_UNAVAILABLE" });
    }
    logger.error({ err: error, method: req.method, url: req.originalUrl }, "Unhandled server error");
    return res.status(500).json({ message: "Something went wrong on the server. Please try again.", code: "INTERNAL_ERROR" });
  });

  return app;
}

export { projectRoot, distDir };
