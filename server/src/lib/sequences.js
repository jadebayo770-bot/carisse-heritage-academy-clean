import { prisma } from "../db.js";

const SEQUENCES = {
  enquiry: "ref_enquiry_seq",
  message: "ref_message_seq",
  admission: "ref_admission_seq",
  staff: "ref_staff_seq",
  invoice: "ref_invoice_seq",
  payment: "ref_payment_seq",
  receipt: "ref_receipt_seq",
};

/** Creates the reference-number sequences if they do not exist yet. */
export async function ensureSequences() {
  for (const name of Object.values(SEQUENCES)) {
    await prisma.$executeRawUnsafe(`CREATE SEQUENCE IF NOT EXISTS ${name}`);
  }
}

/**
 * Returns a concurrency-safe sequential reference such as ADM-2026-00001.
 * kind must be a key of SEQUENCES.
 */
export async function nextReference(kind, prefix, width = 5) {
  const name = SEQUENCES[kind];
  if (!name) throw new Error(`Unknown reference sequence: ${kind}`);
  const rows = await prisma.$queryRawUnsafe(`SELECT nextval('${name}') AS value`);
  const value = Number(rows[0]?.value ?? 1);
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${String(value).padStart(width, "0")}`;
}
