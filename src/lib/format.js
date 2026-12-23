export const DAY_NAMES = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function formatNaira(value) {
  const number = Number(value ?? 0);
  const fractionDigits = Number.isInteger(number) ? 0 : 2;
  return `₦${number.toLocaleString("en-NG", { minimumFractionDigits: fractionDigits, maximumFractionDigits: 2 })}`;
}

export function formatDate(value, { withTime = false } = {}) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const dateOnly = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const options = { day: "2-digit", month: "short", year: "numeric", timeZone: dateOnly ? "UTC" : undefined };
  if (withTime) {
    options.hour = "2-digit";
    options.minute = "2-digit";
  }
  return date.toLocaleDateString("en-GB", options);
}

export function formatDateTime(value) {
  return formatDate(value, { withTime: true });
}

export function todayInput() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function currentMonthInput() {
  return todayInput().slice(0, 7);
}

export function toDateTimeLocalValue(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const LABELS = {
  BANK_TRANSFER: "Bank transfer",
  POS: "POS",
  CHEQUE: "Cheque",
  CASH: "Cash",
  ONLINE: "Online",
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  APPROVED: "Approved",
  PUBLISHED: "Published",
  RETURNED: "Returned",
  UNPAID: "Unpaid",
  PARTIAL: "Part payment",
  PAID: "Paid",
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  WITHDRAWN: "Withdrawn",
  TRANSFERRED: "Transferred",
  GRADUATED: "Graduated",
  SUSPENDED: "Suspended",
  PRESENT: "Present",
  ABSENT: "Absent",
  LATE: "Late",
  EXCUSED: "Excused",
  PENDING: "Pending",
  GRADED: "Graded",
  REVERSED: "Reversed",
  COMPLETED: "Completed",
  MALE: "Male",
  FEMALE: "Female",
  ALL: "Everyone",
  TEACHERS: "Teachers",
  PARENTS: "Parents",
  EVENT: "Event",
  HOLIDAY: "Holiday",
  EXAM: "Examination",
  MEETING: "Meeting",
  TERM: "Term",
  ADMIN: "Administrator",
  TEACHER: "Teacher",
  PARENT: "Parent",
  NEW: "New",
  CONTACTED: "Contacted",
  CLOSED: "Closed",
};

export function label(value) {
  if (value == null) return "—";
  return LABELS[value] || String(value).replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

export function badgeTone(status) {
  const value = String(status || "").toLowerCase();
  if (/(paid|active|published|approved|present|graded|completed|confirmed)/.test(value)) return "success";
  if (/(part|pending|draft|late|submitted|returned|upcoming|new|excused)/.test(value)) return "warning";
  if (/(unpaid|overdue|absent|reversed|suspended|withdrawn)/.test(value)) return "danger";
  if (/(sent|submitted)/.test(value)) return "info";
  return "neutral";
}

export function percent(part, total) {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}
