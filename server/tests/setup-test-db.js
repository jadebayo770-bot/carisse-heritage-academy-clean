/**
 * Prepares a clean, migrated and seeded test database before `npm test`.
 * It uses DATABASE_URL from .env.test (loaded by the npm script) and refuses
 * to run unless NODE_ENV=test, because it DROPS all data in that database.
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

if (process.env.NODE_ENV !== "test") {
  console.error("Refusing to reset the database: NODE_ENV must be 'test'. Run `npm test` instead.");
  process.exit(1);
}

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Copy .env.test.example to .env.test and set your test database URL.");
  process.exit(1);
}

if (!/cais_test|_test\b|\btest\b/i.test(process.env.DATABASE_URL)) {
  console.error("Refusing to reset the database: DATABASE_URL does not look like a test database (name it *test*).");
  process.exit(1);
}

const prismaBin = path.join(root, "node_modules", ".bin", process.platform === "win32" ? "prisma.cmd" : "prisma");

console.log("→ Resetting test database and applying migrations…");
execFileSync(prismaBin, ["migrate", "reset", "--force", "--skip-seed", "--schema", "server/prisma/schema.prisma"], {
  cwd: root,
  env: process.env,
  stdio: "inherit",
});

console.log("→ Seeding test database (admin, roles, grading system)…");
execFileSync(process.execPath, ["server/prisma/seed.js"], { cwd: root, env: process.env, stdio: "inherit" });
