import { prisma } from "../db.js";
import { generateTempPassword, hashPassword, passwordProblem } from "../lib/crypto.js";
import { cell, toCsv } from "../lib/csv.js";
import { getActiveGradingSystem, getCurrentSession, gradeResult } from "../lib/grading.js";
import { nextReference } from "../lib/sequences.js";
import { formatDateOnly, todayDateOnly, toDateOnly } from "../lib/time.js";

export class RowError extends Error {
  constructor(message, column = null) {
    super(message);
    this.column = column;
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const GENDERS = { MALE: "MALE", M: "MALE", FEMALE: "FEMALE", F: "FEMALE" };
const STUDENT_STATUSES = ["ACTIVE", "TRANSFERRED", "WITHDRAWN", "GRADUATED", "SUSPENDED"];
const ATTENDANCE_STATUSES = ["PRESENT", "ABSENT", "LATE", "EXCUSED"];
const PAYMENT_METHODS = {
  CASH: "CASH",
  "BANK TRANSFER": "BANK_TRANSFER",
  BANK_TRANSFER: "BANK_TRANSFER",
  TRANSFER: "BANK_TRANSFER",
  POS: "POS",
  CARD: "POS",
  CHEQUE: "CHEQUE",
  CHECK: "CHEQUE",
  ONLINE: "ONLINE",
};

export const IMPORT_TYPES = {
  students: {
    label: "Students",
    description: "Register students and (optionally) place them in a class for the current academic session.",
    columns: [
      { name: "admissionNumber", required: false, example: "", note: "Leave blank to generate automatically." },
      { name: "firstName", required: true, example: "Amara" },
      { name: "lastName", required: true, example: "Okafor" },
      { name: "middleName", required: false, example: "" },
      { name: "gender", required: true, example: "FEMALE", note: "MALE or FEMALE" },
      { name: "dateOfBirth", required: false, example: "2015-06-14", note: "YYYY-MM-DD" },
      { name: "className", required: false, example: "JSS 1A", note: "Must match an existing class." },
      { name: "status", required: false, example: "ACTIVE", note: "ACTIVE, TRANSFERRED, WITHDRAWN, GRADUATED or SUSPENDED" },
      { name: "address", required: false, example: "" },
      { name: "phone", required: false, example: "" },
      { name: "email", required: false, example: "" },
    ],
  },
  teachers: {
    label: "Teachers",
    description: "Create teacher profiles. Rows with an email address also receive a Teacher Portal account.",
    columns: [
      { name: "staffNumber", required: false, example: "", note: "Leave blank to generate automatically." },
      { name: "firstName", required: true, example: "Daniel" },
      { name: "lastName", required: true, example: "Eze" },
      { name: "email", required: false, example: "daniel.eze@example.com", note: "Required for a portal account." },
      { name: "phone", required: false, example: "08000000000" },
      { name: "gender", required: false, example: "MALE" },
      { name: "qualification", required: false, example: "B.Sc. Mathematics" },
      { name: "password", required: false, example: "", note: "Leave blank to generate a temporary password." },
    ],
  },
  parents: {
    label: "Parents and guardians",
    description: "Create parent profiles and link them to existing students by admission number.",
    columns: [
      { name: "firstName", required: true, example: "Ngozi" },
      { name: "lastName", required: true, example: "Okafor" },
      { name: "email", required: false, example: "ngozi.okafor@example.com", note: "Required for a portal account." },
      { name: "phone", required: false, example: "08000000000" },
      { name: "address", required: false, example: "" },
      { name: "relationship", required: false, example: "Mother" },
      { name: "childrenAdmissionNumbers", required: true, example: "ADM-2026-00001;ADM-2026-00002", note: "Separate multiple admission numbers with ;" },
      { name: "password", required: false, example: "", note: "Leave blank to generate a temporary password." },
    ],
  },
  classes: {
    label: "Classes",
    description: "Create class groups and optionally assign their subjects and class teacher.",
    columns: [
      { name: "name", required: true, example: "JSS 1A" },
      { name: "stage", required: true, example: "Junior Secondary" },
      { name: "level", required: false, example: "JSS 1" },
      { name: "capacity", required: false, example: "30" },
      { name: "room", required: false, example: "Room 12" },
      { name: "classTeacherStaffNumber", required: false, example: "STF-2026-00001" },
      { name: "subjects", required: false, example: "MTH;ENG", note: "Subject codes separated by ;" },
    ],
  },
  attendance: {
    label: "Attendance records",
    description: "Import daily attendance for students already placed in a class.",
    columns: [
      { name: "admissionNumber", required: true, example: "ADM-2026-00001" },
      { name: "date", required: true, example: "2026-01-15", note: "YYYY-MM-DD, not in the future." },
      { name: "status", required: true, example: "PRESENT", note: "PRESENT, ABSENT, LATE or EXCUSED" },
      { name: "note", required: false, example: "" },
    ],
  },
  results: {
    label: "Examination results",
    description: "Import CA and exam scores as draft results for administrator review.",
    columns: [
      { name: "admissionNumber", required: true, example: "ADM-2026-00001" },
      { name: "className", required: false, example: "JSS 1A", note: "Optional check; defaults to the student's current class." },
      { name: "subjectCode", required: true, example: "MTH" },
      { name: "session", required: true, example: "2026/2027" },
      { name: "term", required: true, example: "First Term" },
      { name: "caScore", required: false, example: "24" },
      { name: "examScore", required: false, example: "56" },
      { name: "teacherRemark", required: false, example: "Good progress" },
    ],
  },
  "fee-structures": {
    label: "Fee schedules",
    description: "Create a termly fee schedule for a class and generate invoices for its active students.",
    columns: [
      { name: "className", required: true, example: "JSS 1A" },
      { name: "session", required: true, example: "2026/2027" },
      { name: "term", required: true, example: "First Term" },
      { name: "title", required: true, example: "JSS 1A First Term Fees" },
      { name: "dueDate", required: false, example: "2026-01-31", note: "YYYY-MM-DD" },
      { name: "items", required: true, example: "Tuition:180000; Learning resources:15000", note: "Name:Amount pairs separated by ;" },
    ],
  },
  payments: {
    label: "Fee payments",
    description: "Record fee payments against existing invoices and issue receipts.",
    columns: [
      { name: "admissionNumber", required: true, example: "ADM-2026-00001" },
      { name: "session", required: true, example: "2026/2027" },
      { name: "term", required: true, example: "First Term" },
      { name: "amount", required: true, example: "100000" },
      { name: "method", required: true, example: "BANK TRANSFER", note: "CASH, BANK TRANSFER, POS, CHEQUE or ONLINE" },
      { name: "reference", required: false, example: "TXN-88213" },
      { name: "paidDate", required: false, example: "2026-01-20", note: "Defaults to today." },
      { name: "notes", required: false, example: "" },
    ],
  },
};

export function templateCsv(type) {
  const definition = IMPORT_TYPES[type];
  const headers = definition.columns.map((column) => column.name);
  const sample = Object.fromEntries(definition.columns.map((column) => [column.name, column.example]));
  return toCsv(headers, [sample]);
}

function missingHeaders(type, headers) {
  if (headers.length === 0) return ["file is empty"];
  const normalise = (value) => value.toLowerCase().replace(/[\s_-]+/g, "");
  const available = new Set(headers.map(normalise));
  return IMPORT_TYPES[type].columns
    .filter((column) => column.required && !available.has(normalise(column.name)))
    .map((column) => column.name);
}

function parseDate(value, label, column) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new RowError(`${label} must be in YYYY-MM-DD format.`, column);
  const date = toDateOnly(value);
  if (!date || Number.isNaN(date.getTime()) || formatDateOnly(date) !== value) throw new RowError(`${label} is not a valid date.`, column);
  return date;
}

function parseAmount(value) {
  if (value === "" || value == null) return null;
  const cleaned = String(value).replace(/[₦,\s]/g, "");
  const number = Number(cleaned);
  if (!Number.isFinite(number)) return NaN;
  return number;
}

function parseItems(value) {
  const items = [];
  for (const part of String(value ?? "").split(";").map((entry) => entry.trim()).filter(Boolean)) {
    const index = part.lastIndexOf(":");
    if (index <= 0) throw new RowError(`Fee item "${part}" must use the format Name:Amount.`, "items");
    const name = part.slice(0, index).trim();
    const amount = parseAmount(part.slice(index + 1));
    if (name.length < 2) throw new RowError(`Fee item "${part}" needs a name.`, "items");
    if (!Number.isFinite(amount) || amount <= 0) throw new RowError(`Fee item "${name}" needs a positive amount.`, "items");
    items.push({ name, amount });
  }
  if (items.length === 0) throw new RowError("Add at least one fee item using the format Name:Amount;Name:Amount.", "items");
  return items;
}

function invoiceStatus(total, paid) {
  if (paid >= total && total > 0) return "PAID";
  if (paid > 0) return "PARTIAL";
  return "UNPAID";
}

async function loadRoles(tx) {
  const roles = await tx.role.findMany();
  return Object.fromEntries(roles.map((role) => [role.name, role]));
}

async function createTeacherRow(tx, row, report, roles, rowNumber) {
  const firstName = cell(row, "firstName");
  const lastName = cell(row, "lastName");
  const email = cell(row, "email").toLowerCase();
  const staffNumber = cell(row, "staffNumber") || (await nextReference("staff", "STF"));
  const genderRaw = cell(row, "gender").toUpperCase();
  const password = cell(row, "password");
  if (firstName.length < 2) throw new RowError("First name is required.", "firstName");
  if (lastName.length < 2) throw new RowError("Last name is required.", "lastName");
  if (email && !EMAIL_RE.test(email)) throw new RowError("Email address is not valid.", "email");
  if (genderRaw && !GENDERS[genderRaw]) throw new RowError("Gender must be MALE or FEMALE.", "gender");
  if (password) {
    const problem = passwordProblem(password);
    if (problem) throw new RowError(problem, "password");
  }
  if (await tx.teacher.findUnique({ where: { staffNumber } })) throw new RowError(`Staff number ${staffNumber} already exists.`, "staffNumber");
  if (email && (await tx.teacher.findUnique({ where: { email } }))) throw new RowError(`A teacher with email ${email} already exists.`, "email");
  if (email && (await tx.user.findUnique({ where: { email } }))) throw new RowError(`A user account with email ${email} already exists.`, "email");
  let user = null;
  let temporaryPassword = null;
  if (email) {
    temporaryPassword = password ? null : generateTempPassword();
    const passwordHash = await hashPassword(password || temporaryPassword);
    user = await tx.user.create({
      data: { email, firstName, lastName, passwordHash, roleId: roles.TEACHER.id, mustChangePassword: true },
    });
  }
  const teacher = await tx.teacher.create({
    data: {
      staffNumber,
      firstName,
      lastName,
      email: email || null,
      phone: cell(row, "phone") || null,
      gender: genderRaw ? GENDERS[genderRaw] : null,
      qualification: cell(row, "qualification") || null,
      userId: user?.id ?? null,
    },
  });
  if (user) report.accounts.push({ row: rowNumber, name: `${firstName} ${lastName}`, email, role: "Teacher", temporaryPassword });
  return { id: teacher.id, label: `${firstName} ${lastName} (${staffNumber})` };
}

async function createParentRow(tx, row, report, roles, rowNumber) {
  const firstName = cell(row, "firstName");
  const lastName = cell(row, "lastName");
  const email = cell(row, "email").toLowerCase();
  const password = cell(row, "password");
  const relationship = cell(row, "relationship") || "Guardian";
  if (firstName.length < 2) throw new RowError("First name is required.", "firstName");
  if (lastName.length < 2) throw new RowError("Last name is required.", "lastName");
  if (email && !EMAIL_RE.test(email)) throw new RowError("Email address is not valid.", "email");
  if (password) {
    const problem = passwordProblem(password);
    if (problem) throw new RowError(problem, "password");
  }
  const admissionNumbers = cell(row, "childrenAdmissionNumbers")
    .split(/[;|]/)
    .map((value) => value.trim())
    .filter(Boolean);
  if (admissionNumbers.length === 0) throw new RowError("List at least one child's admission number.", "childrenAdmissionNumbers");
  const children = [];
  for (const admissionNumber of admissionNumbers) {
    const student = await tx.student.findUnique({ where: { admissionNumber } });
    if (!student) throw new RowError(`No student found with admission number ${admissionNumber}.`, "childrenAdmissionNumbers");
    children.push(student);
  }
  if (email && (await tx.parent.findUnique({ where: { email } }))) throw new RowError(`A parent with email ${email} already exists.`, "email");
  if (email && (await tx.user.findUnique({ where: { email } }))) throw new RowError(`A user account with email ${email} already exists.`, "email");
  let user = null;
  let temporaryPassword = null;
  if (email) {
    temporaryPassword = password ? null : generateTempPassword();
    const passwordHash = await hashPassword(password || temporaryPassword);
    user = await tx.user.create({
      data: { email, firstName, lastName, passwordHash, roleId: roles.PARENT.id, mustChangePassword: true },
    });
  }
  const parent = await tx.parent.create({
    data: {
      firstName,
      lastName,
      email: email || null,
      phone: cell(row, "phone") || null,
      address: cell(row, "address") || null,
      userId: user?.id ?? null,
      students: {
        create: children.map((student, index) => ({ studentId: student.id, relationship, isPrimary: index === 0 })),
      },
    },
  });
  if (user) report.accounts.push({ row: rowNumber, name: `${firstName} ${lastName}`, email, role: "Parent", temporaryPassword });
  return { id: parent.id, label: `${firstName} ${lastName}`, children: children.length };
}

async function createClassRow(tx, row) {
  const name = cell(row, "name");
  const stage = cell(row, "stage");
  if (name.length < 2) throw new RowError("Class name is required.", "name");
  if (stage.length < 2) throw new RowError("Stage is required.", "stage");
  if (await tx.schoolClass.findUnique({ where: { name } })) throw new RowError(`Class ${name} already exists.`, "name");
  const capacityRaw = cell(row, "capacity");
  const capacity = capacityRaw ? Number(capacityRaw) : 30;
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500) throw new RowError("Capacity must be a whole number between 1 and 500.", "capacity");
  let classTeacherId = null;
  const staffNumber = cell(row, "classTeacherStaffNumber");
  if (staffNumber) {
    const teacher = await tx.teacher.findUnique({ where: { staffNumber } });
    if (!teacher) throw new RowError(`No teacher found with staff number ${staffNumber}.`, "classTeacherStaffNumber");
    classTeacherId = teacher.id;
  }
  const subjectCodes = cell(row, "subjects")
    .split(/[;|]/)
    .map((value) => value.trim().toUpperCase())
    .filter(Boolean);
  const subjects = [];
  for (const code of subjectCodes) {
    const subject = await tx.subject.findUnique({ where: { code } });
    if (!subject) throw new RowError(`No subject found with code ${code}.`, "subjects");
    subjects.push(subject);
  }
  const classroom = await tx.schoolClass.create({
    data: {
      name,
      stage,
      level: cell(row, "level") || null,
      capacity,
      room: cell(row, "room") || null,
      classTeacherId,
      classSubjects: { create: subjects.map((subject) => ({ subjectId: subject.id })) },
    },
  });
  return { id: classroom.id, label: name, subjects: subjects.length };
}

async function createStudentRow(tx, row, session) {
  const firstName = cell(row, "firstName");
  const lastName = cell(row, "lastName");
  const genderRaw = cell(row, "gender").toUpperCase();
  if (firstName.length < 2) throw new RowError("First name is required.", "firstName");
  if (lastName.length < 2) throw new RowError("Last name is required.", "lastName");
  if (!GENDERS[genderRaw]) throw new RowError("Gender is required and must be MALE or FEMALE.", "gender");
  const dateOfBirth = parseDate(cell(row, "dateOfBirth"), "Date of birth", "dateOfBirth");
  const className = cell(row, "className");
  const statusRaw = cell(row, "status").toUpperCase() || "ACTIVE";
  if (!STUDENT_STATUSES.includes(statusRaw)) throw new RowError(`Status must be one of ${STUDENT_STATUSES.join(", ")}.`, "status");
  let classId = null;
  let classroom = null;
  if (className) {
    classroom = await tx.schoolClass.findUnique({ where: { name: className } });
    if (!classroom) throw new RowError(`Class "${className}" does not exist. Create the class first.`, "className");
    if (!session) throw new RowError("No current academic session is configured. Create a session before placing students.", "className");
    classId = classroom.id;
  }
  const admissionNumber = cell(row, "admissionNumber") || (await nextReference("admission", "ADM"));
  if (await tx.student.findUnique({ where: { admissionNumber } })) throw new RowError(`Admission number ${admissionNumber} already exists.`, "admissionNumber");
  const email = cell(row, "email").toLowerCase();
  if (email && !EMAIL_RE.test(email)) throw new RowError("Email address is not valid.", "email");
  const student = await tx.student.create({
    data: {
      admissionNumber,
      firstName,
      lastName,
      middleName: cell(row, "middleName") || null,
      gender: GENDERS[genderRaw],
      dateOfBirth,
      address: cell(row, "address") || null,
      phone: cell(row, "phone") || null,
      email: email || null,
      status: statusRaw,
      admittedAt: todayDateOnly(),
    },
  });
  if (classId) {
    await tx.enrollment.create({ data: { studentId: student.id, classId, sessionId: session.id, status: "ACTIVE" } });
  }
  return { id: student.id, label: `${firstName} ${lastName} (${admissionNumber})`, className: classroom?.name ?? null };
}

async function createAttendanceRow(tx, row, actorId, session) {
  const admissionNumber = cell(row, "admissionNumber");
  const statusRaw = cell(row, "status").toUpperCase();
  if (!admissionNumber) throw new RowError("Admission number is required.", "admissionNumber");
  if (!ATTENDANCE_STATUSES.includes(statusRaw)) throw new RowError("Status must be PRESENT, ABSENT, LATE or EXCUSED.", "status");
  const date = parseDate(cell(row, "date"), "Date", "date");
  if (!date) throw new RowError("Date is required.", "date");
  const today = todayDateOnly();
  if (date.getTime() > today.getTime()) throw new RowError("Attendance cannot be recorded for a future date.", "date");
  const student = await tx.student.findUnique({ where: { admissionNumber } });
  if (!student) throw new RowError(`No student found with admission number ${admissionNumber}.`, "admissionNumber");
  if (!session) throw new RowError("No current academic session is configured.", "date");
  const enrolment = await tx.enrollment.findFirst({ where: { studentId: student.id, sessionId: session.id, status: "ACTIVE" } });
  if (!enrolment) throw new RowError("Student is not placed in a class for the current session.", "admissionNumber");
  const existing = await tx.attendance.findUnique({ where: { studentId_date: { studentId: student.id, date } } });
  if (existing) throw new RowError(`Attendance for ${admissionNumber} on ${cell(row, "date")} already exists.`, "date");
  const record = await tx.attendance.create({
    data: { studentId: student.id, classId: enrolment.classId, date, status: statusRaw, note: cell(row, "note") || null, recordedById: actorId },
  });
  return { id: record.id, label: `${student.firstName} ${student.lastName} · ${cell(row, "date")} · ${statusRaw}` };
}

async function createResultRow(tx, row, actorId, session, grading) {
  const admissionNumber = cell(row, "admissionNumber");
  const subjectCode = cell(row, "subjectCode").toUpperCase();
  const termName = cell(row, "term");
  const sessionName = cell(row, "session");
  const className = cell(row, "className");
  if (!admissionNumber) throw new RowError("Admission number is required.", "admissionNumber");
  if (!subjectCode) throw new RowError("Subject code is required.", "subjectCode");
  if (!termName || !sessionName) throw new RowError("Session and term are required.", "term");
  const student = await tx.student.findUnique({ where: { admissionNumber } });
  if (!student) throw new RowError(`No student found with admission number ${admissionNumber}.`, "admissionNumber");
  if (!session) throw new RowError("No current academic session is configured.", "session");
  const enrolment = await tx.enrollment.findFirst({ where: { studentId: student.id, sessionId: session.id, status: "ACTIVE" }, include: { class: true } });
  if (!enrolment) throw new RowError("Student is not placed in a class for the current session.", "admissionNumber");
  if (className && enrolment.class.name !== className) {
    throw new RowError(`Student is in ${enrolment.class.name}, not ${className}.`, "className");
  }
  const subject = await tx.subject.findUnique({ where: { code: subjectCode } });
  if (!subject) throw new RowError(`No subject found with code ${subjectCode}.`, "subjectCode");
  const term = await tx.term.findFirst({ where: { name: termName, session: { name: sessionName } } });
  if (!term) throw new RowError(`No term "${termName}" found in session "${sessionName}".`, "term");
  const caRaw = cell(row, "caScore");
  const examRaw = cell(row, "examScore");
  const caScore = parseAmount(caRaw);
  const examScore = parseAmount(examRaw);
  const caMax = grading?.caMax ?? 30;
  const examMax = grading?.examMax ?? 70;
  if (caScore != null && (Number.isNaN(caScore) || caScore < 0 || caScore > caMax)) throw new RowError(`CA score must be between 0 and ${caMax}.`, "caScore");
  if (examScore != null && (Number.isNaN(examScore) || examScore < 0 || examScore > examMax)) throw new RowError(`Exam score must be between 0 and ${examMax}.`, "examScore");
  if (caScore == null && examScore == null) throw new RowError("Enter a CA score, an exam score, or both.", "caScore");
  let assessment = await tx.assessment.findUnique({
    where: { classId_subjectId_termId: { classId: enrolment.classId, subjectId: subject.id, termId: term.id } },
  });
  if (!assessment) {
    assessment = await tx.assessment.create({
      data: { title: `${subject.name} — ${term.name}`, classId: enrolment.classId, subjectId: subject.id, termId: term.id, caMax, examMax, createdById: actorId },
    });
  }
  const existing = await tx.result.findUnique({ where: { assessmentId_studentId: { assessmentId: assessment.id, studentId: student.id } } });
  if (existing) throw new RowError(`A result for ${admissionNumber} in ${subjectCode} (${termName}) already exists.`, "admissionNumber");
  const graded = gradeResult({
    caScore,
    examScore,
    caMax: assessment.caMax,
    examMax: assessment.examMax,
    bands: grading?.bands?.length ? grading.bands : undefined,
  });
  const result = await tx.result.create({
    data: {
      assessmentId: assessment.id,
      studentId: student.id,
      caScore,
      examScore,
      total: graded.total,
      grade: graded.grade,
      remark: graded.remark,
      teacherRemark: cell(row, "teacherRemark") || null,
      status: "DRAFT",
    },
  });
  return { id: result.id, label: `${student.firstName} ${student.lastName} · ${subject.code} · ${graded.total ?? "—"}` };
}

async function createFeeStructureRow(tx, row, actorId, session) {
  const className = cell(row, "className");
  const sessionName = cell(row, "session");
  const termName = cell(row, "term");
  const title = cell(row, "title");
  if (!className || !sessionName || !termName) throw new RowError("Class, session and term are required.", "className");
  if (title.length < 2) throw new RowError("Title is required.", "title");
  const classroom = await tx.schoolClass.findUnique({ where: { name: className } });
  if (!classroom) throw new RowError(`Class "${className}" does not exist.`, "className");
  const term = await tx.term.findFirst({ where: { name: termName, session: { name: sessionName } } });
  if (!term) throw new RowError(`No term "${termName}" found in session "${sessionName}".`, "term");
  const dueDate = parseDate(cell(row, "dueDate"), "Due date", "dueDate");
  const items = parseItems(cell(row, "items"));
  const existing = await tx.feeStructure.findUnique({ where: { termId_classId: { termId: term.id, classId: classroom.id } } });
  if (existing) throw new RowError(`A fee schedule already exists for ${className} in ${termName}.`, "className");
  const structure = await tx.feeStructure.create({
    data: {
      title,
      termId: term.id,
      classId: classroom.id,
      dueDate,
      createdById: actorId,
      items: { create: items },
    },
    include: { items: true },
  });
  if (!session) throw new RowError("No current academic session is configured.", "session");
  const enrolments = await tx.enrollment.findMany({
    where: { classId: classroom.id, sessionId: term.sessionId, status: "ACTIVE", student: { status: "ACTIVE" } },
    orderBy: { studentId: "asc" },
  });
  const total = items.reduce((sum, item) => sum + item.amount, 0);
  let invoicesCreated = 0;
  for (const enrolment of enrolments) {
    const invoiceNumber = await nextReference("invoice", "INV");
    await tx.invoice.create({
      data: {
        invoiceNumber,
        studentId: enrolment.studentId,
        termId: term.id,
        feeStructureId: structure.id,
        totalAmount: total,
        status: "UNPAID",
        dueDate,
        createdById: actorId,
        items: { create: items.map((item) => ({ description: item.name, amount: item.amount })) },
      },
    });
    invoicesCreated += 1;
  }
  return { id: structure.id, label: `${title} (${className})`, invoicesCreated };
}

async function createPaymentRow(tx, row, actorId) {
  const admissionNumber = cell(row, "admissionNumber");
  const sessionName = cell(row, "session");
  const termName = cell(row, "term");
  const amount = parseAmount(cell(row, "amount"));
  const methodRaw = cell(row, "method").toUpperCase();
  if (!admissionNumber) throw new RowError("Admission number is required.", "admissionNumber");
  if (!sessionName || !termName) throw new RowError("Session and term are required.", "term");
  if (!Number.isFinite(amount) || amount <= 0) throw new RowError("Amount must be a positive number.", "amount");
  const method = PAYMENT_METHODS[methodRaw];
  if (!method) throw new RowError("Method must be CASH, BANK TRANSFER, POS, CHEQUE or ONLINE.", "method");
  const student = await tx.student.findUnique({ where: { admissionNumber } });
  if (!student) throw new RowError(`No student found with admission number ${admissionNumber}.`, "admissionNumber");
  const term = await tx.term.findFirst({ where: { name: termName, session: { name: sessionName } } });
  if (!term) throw new RowError(`No term "${termName}" found in session "${sessionName}".`, "term");
  const invoice = await tx.invoice.findFirst({
    where: { studentId: student.id, termId: term.id, status: { not: "CANCELLED" } },
    include: { payments: { where: { status: "COMPLETED" } } },
    orderBy: { id: "desc" },
  });
  if (!invoice) throw new RowError(`No fee invoice exists for ${admissionNumber} in ${termName} ${sessionName}.`, "term");
  const paid = invoice.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
  const balance = Math.round((Number(invoice.totalAmount) - paid) * 100) / 100;
  if (balance <= 0) throw new RowError(`The invoice for ${admissionNumber} is already fully paid.`, "amount");
  if (amount > balance) throw new RowError(`Amount exceeds the outstanding balance of ${balance}.`, "amount");
  const paidAt = parseDate(cell(row, "paidDate"), "Payment date", "paidDate") ?? todayDateOnly();
  if (paidAt.getTime() > todayDateOnly().getTime()) throw new RowError("Payment date cannot be in the future.", "paidDate");
  const paymentNumber = await nextReference("payment", "PAY");
  const receiptNumber = await nextReference("receipt", "RCT");
  const payment = await tx.payment.create({
    data: {
      paymentNumber,
      invoiceId: invoice.id,
      studentId: student.id,
      amount,
      method,
      reference: cell(row, "reference") || null,
      paidAt,
      notes: cell(row, "notes") || null,
      recordedById: actorId,
      receipt: { create: { receiptNumber, studentId: student.id, issuedById: actorId } },
    },
  });
  await tx.invoice.update({ where: { id: invoice.id }, data: { status: invoiceStatus(Number(invoice.totalAmount), paid + amount) } });
  return { id: payment.id, label: `${student.firstName} ${student.lastName} · ${amount} · ${receiptNumber}`, receiptNumber };
}

class DryRunRollback extends Error {}

export function isDryRunRollback(error) {
  return error instanceof DryRunRollback;
}

async function runRows(tx, type, rows, actor, report) {
  const roles = await loadRoles(tx);
  const session = await getCurrentSession();
  const grading = await getActiveGradingSystem();
  for (const { rowNumber, data } of rows) {
    try {
      let record;
      switch (type) {
        case "students":
          record = await createStudentRow(tx, data, session);
          break;
        case "teachers":
          record = await createTeacherRow(tx, data, report, roles, rowNumber);
          break;
        case "parents":
          record = await createParentRow(tx, data, report, roles, rowNumber);
          break;
        case "classes":
          record = await createClassRow(tx, data);
          break;
        case "attendance":
          record = await createAttendanceRow(tx, data, actor.id, session);
          break;
        case "results":
          record = await createResultRow(tx, data, actor.id, session, grading);
          break;
        case "fee-structures":
          record = await createFeeStructureRow(tx, data, actor.id, session);
          break;
        case "payments":
          record = await createPaymentRow(tx, data, actor.id);
          break;
        default:
          throw new RowError(`Unknown import type "${type}".`);
      }
      report.created += 1;
      report.records.push({ row: rowNumber, ...record });
    } catch (error) {
      if (error instanceof RowError) {
        report.invalid += 1;
        report.errors.push({ row: rowNumber, column: error.column ?? undefined, message: error.message });
      } else {
        // Unexpected database error: keep the transaction healthy by rethrowing.
        error.rowNumber = rowNumber;
        throw error;
      }
    }
  }
}

/**
 * Imports rows for a type. When dryRun is true all writes happen inside a
 * transaction that is rolled back, so validation reflects the final state
 * without changing data.
 */
export async function importRows({ type, rows, actor, dryRun }) {
  const report = {
    type,
    dryRun: Boolean(dryRun),
    totalRows: rows.length,
    created: 0,
    invalid: 0,
    errors: [],
    records: [],
    accounts: [],
    warnings: [],
    startedAt: new Date().toISOString(),
  };
  if (dryRun) {
    try {
      await prisma.$transaction(
        async (tx) => {
          await runRows(tx, type, rows, actor, report);
          throw new DryRunRollback("dry run complete");
        },
        { timeout: 120000, maxWait: 10000 },
      );
    } catch (error) {
      if (!isDryRunRollback(error)) {
        if (error?.rowNumber) {
          report.errors.push({ row: error.rowNumber, message: "This row could not be validated against the database." });
          report.invalid += 1;
          report.created -= 1;
        } else {
          throw error;
        }
      }
    }
    return report;
  }
  // Real import: each row commits on its own, so valid rows survive row-level errors.
  try {
    await runRows(prisma, type, rows, actor, report);
  } catch (error) {
    report.errors.push({
      row: error?.rowNumber ?? 0,
      message: `Import stopped at this row: ${error?.code === "P2002" ? "a duplicate record was found." : "unexpected database error."}`,
    });
    report.invalid += 1;
  }
  return report;
}

export { missingHeaders };
