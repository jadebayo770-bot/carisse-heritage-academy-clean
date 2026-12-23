import { createApp } from "./app.js";
import { config, assertProductionConfig } from "./config.js";
import { prisma } from "./db.js";
import { logger } from "./lib/logger.js";
import { ensureSequences } from "./lib/sequences.js";

async function main() {
  assertProductionConfig();
  await prisma.$connect();
  await ensureSequences();
  const app = createApp();
  const server = app.listen(config.port, "0.0.0.0", () => {
    logger.info(`School Management System API listening on port ${config.port} (${config.nodeEnv})`);
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} received; shutting down`);
    server.close(async () => {
      await prisma.$disconnect().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch(async (error) => {
  logger.error({ err: error }, "Server failed to start");
  await prisma.$disconnect().catch(() => {});
  process.exit(1);
});
