import crypto from "node:crypto";
import bcrypt from "bcryptjs";

const BCRYPT_ROUNDS = 12;

export function hashPassword(plain) {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export function verifyPassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("hex");
}

export function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

const PASSWORD_RULE = "Password must be at least 8 characters and include at least one letter and one number.";

export function passwordProblem(password) {
  if (typeof password !== "string" || password.length < 8) return PASSWORD_RULE;
  if (password.length > 128) return "Password must be 128 characters or fewer.";
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return PASSWORD_RULE;
  return null;
}

/** Generates a readable temporary password that satisfies the password rule. */
export function generateTempPassword() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const pick = (set, count) =>
    Array.from({ length: count }, () => set[crypto.randomInt(set.length)]).join("");
  return `${pick(letters, 6)}-${pick(digits, 3)}${crypto.randomInt(10)}`;
}
