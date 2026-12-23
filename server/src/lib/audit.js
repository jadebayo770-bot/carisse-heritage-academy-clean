import { prisma } from "../db.js";

/** Writes an audit log entry. Never throws: auditing must not break a request. */
export async function audit(req, action, { entityType = null, entityId = null, summary, metadata = null } = {}) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: req?.user?.id ?? null,
        action,
        entityType,
        entityId: entityId == null ? null : String(entityId),
        summary: summary || action,
        metadata: metadata ?? undefined,
        ipAddress: req?.ip?.slice(0, 60) ?? null,
      },
    });
  } catch {
    // Logging must never fail the main operation.
  }
}

export function changedFields(before, after, keys) {
  const changes = {};
  for (const key of keys) {
    if (JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key])) {
      changes[key] = { from: before?.[key] ?? null, to: after?.[key] ?? null };
    }
  }
  return changes;
}
