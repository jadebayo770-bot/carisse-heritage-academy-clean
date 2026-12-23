import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { PERMISSIONS, ROLE_DEFINITIONS } from "../src/lib/permissions.js";
import { DEFAULT_BANDS } from "../src/lib/grading.js";
import { nextReference, ensureSequences } from "../src/lib/sequences.js";
import { config } from "../src/config.js";

const prisma = new PrismaClient();
const BCRYPT_ROUNDS = 10; // seed only; the API always hashes with 12 rounds

const dateOnly = (date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
const iso = (d) => d.toISOString().slice(0, 10);

async function seedRolesAndPermissions() {
  for (const permission of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key: permission.key },
      create: permission,
      update: { label: permission.label, category: permission.category },
    });
  }
  const permissions = await prisma.permission.findMany();
  const byKey = new Map(permissions.map((permission) => [permission.key, permission.id]));
  for (const [name, definition] of Object.entries(ROLE_DEFINITIONS)) {
    const role = await prisma.role.upsert({
      where: { name },
      create: { name, label: definition.label, description: definition.description },
      update: { label: definition.label, description: definition.description },
    });
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: definition.permissions.map((key) => ({ roleId: role.id, permissionId: byKey.get(key) })).filter((row) => row.permissionId),
      skipDuplicates: true,
    });
  }
  console.log(`✔ Roles and ${permissions.length} permissions are ready`);
}

async function seedAdmin() {
  const email = config.seedAdmin.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`✔ Administrator account already exists (${email})`);
    return existing;
  }
  let password = config.seedAdmin.password;
  if (!password) {
    if (config.isProd) throw new Error("SEED_ADMIN_PASSWORD must be set before seeding in production.");
    password = "ChangeMe!2026";
    console.log("⚠ SEED_ADMIN_PASSWORD was not set; using the development default password.");
  }
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    throw new Error("SEED_ADMIN_PASSWORD must be at least 8 characters and include a letter and a number.");
  }
  const role = await prisma.role.findUnique({ where: { name: "ADMIN" } });
  const admin = await prisma.user.create({
    data: {
      email,
      firstName: config.seedAdmin.firstName,
      lastName: config.seedAdmin.lastName,
      passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
      roleId: role.id,
      isActive: true,
      mustChangePassword: false,
    },
  });
  console.log(`✔ Administrator account created: ${email}`);
  return admin;
}

async function seedGrading() {
  const existing = await prisma.gradingSystem.findFirst({ where: { isActive: true } });
  if (existing) return existing;
  const count = await prisma.gradingSystem.count();
  const system = await prisma.gradingSystem.create({
    data: {
      name: "Standard Grading (A–F)",
      description: "Default percentage bands. Administrators can edit or replace this system.",
      caMax: 30,
      examMax: 70,
      isActive: true,
      bands: { create: DEFAULT_BANDS.map((band, index) => ({ ...band, sortOrder: index + 1 })) },
    },
  });
  console.log(`✔ Grading system created (${count} existing)`);
  return system;
}

function buildCalendar() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const startYear = month >= 8 ? year : year - 1;
  const sessionName = `${startYear}/${startYear + 1}`;
  const terms = [
    { name: "First Term", sequence: 1, start: new Date(Date.UTC(startYear, 8, 1)), end: new Date(Date.UTC(startYear, 11, 18)) },
    { name: "Second Term", sequence: 2, start: new Date(Date.UTC(startYear + 1, 0, 6)), end: new Date(Date.UTC(startYear + 1, 3, 2)) },
    { name: "Third Term", sequence: 3, start: new Date(Date.UTC(startYear + 1, 3, 20)), end: new Date(Date.UTC(startYear + 1, 6, 24)) },
  ];
  const currentTermIndex = month >= 8 || month === 1 ? 0 : month <= 3 ? 1 : 2;
  return {
    sessionName,
    start: new Date(Date.UTC(startYear, 8, 1)),
    end: new Date(Date.UTC(startYear + 1, 6, 31)),
    terms: terms.map((term, index) => ({ ...term, isCurrent: index === currentTermIndex })),
    currentTermIndex,
    startYear,
  };
}

function makeRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

async function seedDemo() {
  if ((await prisma.schoolClass.count()) > 0) {
    console.log("✔ Demo data already present; skipping demo seed");
    return;
  }
  console.log("… Seeding demo school data (SEED_DEMO_DATA=true)");
  const random = makeRandom(20260101);
  const calendar = buildCalendar();
  const session = await prisma.academicSession.create({
    data: { name: calendar.sessionName, startDate: calendar.start, endDate: calendar.end, isCurrent: true },
  });
  const terms = [];
  for (const term of calendar.terms) {
    terms.push(
      await prisma.term.create({
        data: { sessionId: session.id, name: term.name, sequence: term.sequence, startDate: term.start, endDate: term.end, isCurrent: term.isCurrent },
      }),
    );
  }
  const currentTerm = terms[calendar.currentTermIndex];
  const grading = await prisma.gradingSystem.findFirst({ where: { isActive: true }, include: { bands: { orderBy: { sortOrder: "asc" } } } });

  // Subjects
  const subjectDefs = [
    ["MTH", "Mathematics"],
    ["ENG", "English Language"],
    ["SCI", "Basic Science"],
    ["CIV", "Civic Education"],
    ["CRT", "Christian Religious Studies"],
    ["ICT", "Computer Studies"],
  ];
  const subjects = {};
  for (const [code, name] of subjectDefs) {
    subjects[code] = await prisma.subject.create({ data: { code, name } });
  }

  // Teachers with accounts
  const teacherRole = await prisma.role.findUnique({ where: { name: "TEACHER" } });
  const parentRole = await prisma.role.findUnique({ where: { name: "PARENT" } });
  const teacherHash = await bcrypt.hash("Teacher#2026", BCRYPT_ROUNDS);
  const parentHash = await bcrypt.hash("Parent#2026", BCRYPT_ROUNDS);
  const teacherDefs = [
    { firstName: "Adaeze", lastName: "Bello", email: "teacher1@school.test", subject: "MTH", qualification: "B.Sc. Mathematics, PGDE" },
    { firstName: "Chinedu", lastName: "Adeyemi", email: "teacher2@school.test", subject: "ENG", qualification: "B.A. English" },
    { firstName: "Fatima", lastName: "Musa", email: "teacher3@school.test", subject: "SCI", qualification: "B.Sc. Biology" },
    { firstName: "Kelechi", lastName: "Ojo", email: "teacher4@school.test", subject: "ICT", qualification: "B.Sc. Computer Science" },
  ];
  const teachers = [];
  for (const def of teacherDefs) {
    const staffNumber = await nextReference("staff", "STF");
    const user = await prisma.user.create({
      data: { email: def.email, firstName: def.firstName, lastName: def.lastName, passwordHash: teacherHash, roleId: teacherRole.id },
    });
    teachers.push(
      await prisma.teacher.create({
        data: { staffNumber, firstName: def.firstName, lastName: def.lastName, email: def.email, gender: def.firstName === "Chinedu" || def.firstName === "Kelechi" ? "MALE" : "FEMALE", qualification: def.qualification, userId: user.id },
      }),
    );
  }
  const [tMth, tEng, tSci, tIct] = teachers;

  // Classes and subject-teacher assignments
  const classDefs = [
    { name: "JSS 1A", stage: "Junior Secondary", level: "JSS 1", room: "Room 12", classTeacher: tMth, subjects: { MTH: tMth, ENG: tEng, SCI: tSci, CIV: tEng, CRT: tEng, ICT: tIct } },
    { name: "JSS 2A", stage: "Junior Secondary", level: "JSS 2", room: "Room 14", classTeacher: tEng, subjects: { MTH: tMth, ENG: tEng, SCI: tSci, CIV: tEng, ICT: tIct } },
    { name: "SSS 1A", stage: "Senior Secondary", level: "SS 1", room: "Room 21", classTeacher: tSci, subjects: { MTH: tMth, ENG: tEng, CIV: tEng, ICT: tIct } },
    { name: "Primary 5A", stage: "Primary", level: "Primary 5", room: "Room 6", classTeacher: tIct, subjects: { MTH: tMth, ENG: tEng, SCI: tSci, CIV: tEng } },
  ];
  const classes = {};
  for (const def of classDefs) {
    const classroom = await prisma.schoolClass.create({
      data: { name: def.name, stage: def.stage, level: def.level, room: def.room, capacity: 30, classTeacherId: def.classTeacher.id },
    });
    for (const [code, teacher] of Object.entries(def.subjects)) {
      await prisma.classSubject.create({ data: { classId: classroom.id, subjectId: subjects[code].id, teacherId: teacher.id } });
    }
    classes[def.name] = classroom;
  }

  // Students
  const studentDefs = [
    ["Chidera", "Nwosu", "FEMALE", "JSS 1A", "2014-03-11"],
    ["Zara", "Ibrahim", "FEMALE", "JSS 1A", "2014-07-22"],
    ["Tobi", "Adebayo", "MALE", "JSS 1A", "2014-01-09"],
    ["Amara", "Okafor", "FEMALE", "JSS 1A", "2014-05-30"],
    ["Emeka", "Eze", "MALE", "JSS 1A", "2014-09-17"],
    ["Halima", "Sani", "FEMALE", "JSS 1A", "2014-11-02"],
    ["Daniel", "Okoro", "MALE", "JSS 2A", "2013-04-25"],
    ["Ifeoma", "Nnamdi", "FEMALE", "JSS 2A", "2013-08-13"],
    ["Yusuf", "Bello", "MALE", "JSS 2A", "2013-02-07"],
    ["Grace", "Danjuma", "FEMALE", "JSS 2A", "2013-10-19"],
    ["Samuel", "Afolabi", "MALE", "JSS 2A", "2013-12-01"],
    ["Blessing", "Umeh", "FEMALE", "SSS 1A", "2011-06-15"],
    ["Ibrahim", "Lawal", "MALE", "SSS 1A", "2011-03-28"],
    ["Precious", "Ekong", "FEMALE", "SSS 1A", "2011-09-05"],
    ["Victor", "Chukwu", "MALE", "SSS 1A", "2011-01-20"],
    ["Oluwaseun", "Balogun", "MALE", "Primary 5A", "2015-04-12"],
    ["Chiamaka", "Nwosu", "FEMALE", "Primary 5A", "2015-08-24"],
    ["Musa", "Abubakar", "MALE", "Primary 5A", "2015-02-18"],
    ["Esther", "Gideon", "FEMALE", "Primary 5A", "2015-10-09"],
  ];
  const students = {};
  for (const [firstName, lastName, gender, className, dob] of studentDefs) {
    const admissionNumber = await nextReference("admission", "ADM");
    const student = await prisma.student.create({
      data: {
        admissionNumber,
        firstName,
        lastName,
        gender,
        dateOfBirth: new Date(`${dob}T00:00:00.000Z`),
        admittedAt: new Date(Date.UTC(calendar.startYear, 8, 8)),
        address: "Gwagwalada, Abuja",
      },
    });
    await prisma.enrollment.create({ data: { studentId: student.id, classId: classes[className].id, sessionId: session.id, status: "ACTIVE" } });
    students[`${firstName} ${lastName}`] = student;
  }

  // Parents (one parent has two children in different classes)
  const parentDefs = [
    {
      firstName: "Ngozi", lastName: "Nwosu", email: "parent1@school.test", phone: "+234 803 000 0001", occupation: "Doctor",
      children: [["Chidera Nwosu", "Mother", true], ["Chiamaka Nwosu", "Mother", true]],
    },
    {
      firstName: "Amina", lastName: "Ibrahim", email: "parent2@school.test", phone: "+234 803 000 0002", occupation: "Civil Servant",
      children: [["Zara Ibrahim", "Mother", true]],
    },
    {
      firstName: "Femi", lastName: "Adebayo", email: "parent3@school.test", phone: "+234 803 000 0003", occupation: "Business Owner",
      children: [["Tobi Adebayo", "Father", true]],
    },
  ];
  const parents = [];
  for (const def of parentDefs) {
    const user = await prisma.user.create({
      data: { email: def.email, firstName: def.firstName, lastName: def.lastName, passwordHash: parentHash, roleId: parentRole.id },
    });
    parents.push(
      await prisma.parent.create({
        data: {
          firstName: def.firstName,
          lastName: def.lastName,
          email: def.email,
          phone: def.phone,
          occupation: def.occupation,
          address: "Gwagwalada, Abuja",
          userId: user.id,
          students: { create: def.children.map(([name, relationship, isPrimary]) => ({ studentId: students[name].id, relationship, isPrimary })) },
        },
      }),
    );
  }

  // Attendance for the last 12 weekdays
  const attendanceDays = [];
  for (let cursor = new Date(dateOnly(new Date())); attendanceDays.length < 12; cursor.setUTCDate(cursor.getUTCDate() - 1)) {
    const day = cursor.getUTCDay();
    if (day >= 1 && day <= 5) attendanceDays.push(new Date(cursor));
  }
  const rosterByClass = {};
  for (const [name, classroom] of Object.entries(classes)) {
    rosterByClass[classroom.id] = Object.entries(students)
      .filter(([studentName]) => studentDefs.find(([first, last]) => `${first} ${last}` === studentName)?.[3] === name)
      .map(([, student]) => student);
  }
  for (const classroom of Object.values(classes)) {
    for (const date of attendanceDays) {
      for (const student of rosterByClass[classroom.id]) {
        const roll = random();
        const status = roll < 0.86 ? "PRESENT" : roll < 0.92 ? "LATE" : roll < 0.97 ? "ABSENT" : "EXCUSED";
        await prisma.attendance.create({
          data: { studentId: student.id, classId: classroom.id, date, status, recordedById: [tMth, tEng, tSci, tIct].find((t) => t.id === classroom.classTeacherId).userId },
        });
      }
    }
  }

  // Timetable (greedy, no class or teacher double-booking)
  const periods = [
    { start: "08:00", end: "08:40" },
    { start: "08:40", end: "09:20" },
    { start: "09:20", end: "10:00" },
    { start: "10:20", end: "11:00" },
    { start: "11:00", end: "11:40" },
  ];
  const classSubjectMap = {};
  for (const [name, classroom] of Object.entries(classes)) {
    classSubjectMap[classroom.id] = await prisma.classSubject.findMany({ where: { classId: classroom.id }, include: { subject: true } });
  }
  const busyTeacher = new Set();
  for (let day = 1; day <= 5; day += 1) {
    for (let p = 0; p < periods.length; p += 1) {
      for (const def of classDefs) {
        const classroom = classes[def.name];
        const candidates = classSubjectMap[classroom.id].filter((link) => link.teacherId && !busyTeacher.has(`${day}:${p}:${link.teacherId}`));
        if (candidates.length === 0) continue;
        const existingToday = await prisma.timetableEntry.count({ where: { classId: classroom.id, dayOfWeek: day, subjectId: { in: candidates.map((c) => c.subjectId) } } });
        const pick = candidates[(day * 3 + p + existingToday) % candidates.length];
        if (!pick) continue;
        // Avoid repeating a subject on the same day for the same class when an alternative exists.
        const usedToday = new Set((await prisma.timetableEntry.findMany({ where: { classId: classroom.id, dayOfWeek: day }, select: { subjectId: true } })).map((row) => row.subjectId));
        const fresh = candidates.find((link) => !usedToday.has(link.subjectId)) ?? pick;
        busyTeacher.add(`${day}:${p}:${fresh.teacherId}`);
        await prisma.timetableEntry.create({
          data: { classId: classroom.id, subjectId: fresh.subjectId, teacherId: fresh.teacherId, dayOfWeek: day, startTime: periods[p].start, endTime: periods[p].end, room: classroom.room },
        });
      }
    }
  }

  // Assignments
  const now = new Date();
  const jss1 = classes["JSS 1A"];
  const jss2 = classes["JSS 2A"];
  const daysFromNow = (days) => new Date(now.getTime() + days * 86400000);
  const assignmentDefs = [
    { title: "Fraction word problems", description: "Complete exercises 1–10 on pages 42–43 of the mathematics workbook.", classId: jss1.id, subjectId: subjects.MTH.id, teacherId: tMth.id, dueDate: daysFromNow(5), maxScore: 20 },
    { title: "Descriptive essay: My hometown", description: "Write a 250-word descriptive essay. Bring your draft to the next lesson.", classId: jss1.id, subjectId: subjects.ENG.id, teacherId: tEng.id, dueDate: daysFromNow(2), maxScore: 20 },
    { title: "Photosynthesis diagram", description: "Draw and label the process of photosynthesis.", classId: jss2.id, subjectId: subjects.SCI.id, teacherId: tSci.id, dueDate: daysFromNow(-2), maxScore: 20 },
  ];
  for (const def of assignmentDefs) {
    const roster = rosterByClass[def.classId];
    const assignment = await prisma.assignment.create({
      data: {
        title: def.title, description: def.description, classId: def.classId, subjectId: def.subjectId, teacherId: def.teacherId,
        termId: currentTerm.id, dueDate: def.dueDate, maxScore: def.maxScore, status: "PUBLISHED",
        submissions: { create: roster.map((student) => ({ studentId: student.id, status: "PENDING" })) },
      },
      include: { submissions: true },
    });
    if (def.title === "Fraction word problems") {
      await prisma.assignmentSubmission.updateMany({ where: { assignmentId: assignment.id, studentId: roster[0].id }, data: { status: "GRADED", score: 17, feedback: "Clear working. Revise question 8.", submittedAt: now } });
      await prisma.assignmentSubmission.updateMany({ where: { assignmentId: assignment.id, studentId: roster[1].id }, data: { status: "SUBMITTED", submittedAt: now } });
    }
    if (def.title === "Descriptive essay: My hometown") {
      await prisma.assignmentSubmission.updateMany({ where: { assignmentId: assignment.id, studentId: roster[0].id }, data: { status: "SUBMITTED", submittedAt: now } });
    }
  }

  // Fee schedules and invoices
  const feeDefs = [
    { classId: classes["JSS 1A"].id, title: "JSS 1A Termly Fees", items: [["Tuition", 180000], ["Learning resources", 15000], ["School transport", 20000]] },
    { classId: classes["JSS 2A"].id, title: "JSS 2A Termly Fees", items: [["Tuition", 190000], ["Learning resources", 15000], ["School transport", 20000]] },
    { classId: classes["SSS 1A"].id, title: "SSS 1A Termly Fees", items: [["Tuition", 210000], ["Learning resources", 20000], ["School transport", 20000]] },
    { classId: classes["Primary 5A"].id, title: "Primary 5A Termly Fees", items: [["Tuition", 120000], ["Learning resources", 12000], ["School transport", 18000]] },
  ];
  const invoicesByStudent = new Map();
  for (const def of feeDefs) {
    const total = def.items.reduce((sum, [, amount]) => sum + amount, 0);
    const structure = await prisma.feeStructure.create({
      data: {
        title: def.title, termId: currentTerm.id, classId: def.classId, dueDate: daysFromNow(14),
        items: { create: def.items.map(([name, amount]) => ({ name, amount })) },
      },
    });
    for (const student of rosterByClass[def.classId]) {
      const invoiceNumber = await nextReference("invoice", "INV");
      const invoice = await prisma.invoice.create({
        data: {
          invoiceNumber, studentId: student.id, termId: currentTerm.id, feeStructureId: structure.id, totalAmount: total,
          status: "UNPAID", dueDate: daysFromNow(14),
          items: { create: def.items.map(([name, amount]) => ({ description: name, amount })) },
        },
      });
      invoicesByStudent.set(student.id, invoice);
    }
  }
  const recordPayment = async (studentName, amount, method, reference) => {
    const student = students[studentName];
    const invoice = invoicesByStudent.get(student.id);
    const paidBefore = (await prisma.payment.aggregate({ where: { invoiceId: invoice.id, status: "COMPLETED" }, _sum: { amount: true } }))._sum.amount ?? 0;
    const total = Number(invoice.totalAmount);
    const paymentNumber = await nextReference("payment", "PAY");
    const receiptNumber = await nextReference("receipt", "RCT");
    await prisma.payment.create({
      data: {
        paymentNumber, invoiceId: invoice.id, studentId: student.id, amount, method, reference, paidAt: daysFromNow(-3),
        receipt: { create: { receiptNumber, studentId: student.id } },
      },
    });
    const status = Number(paidBefore) + amount >= total ? "PAID" : "PARTIAL";
    await prisma.invoice.update({ where: { id: invoice.id }, data: { status } });
  };
  await recordPayment("Chidera Nwosu", 150000, "BANK_TRANSFER", "SEED-TXN-001");
  await recordPayment("Chiamaka Nwosu", 150000, "POS", "SEED-TXN-002");
  await recordPayment("Zara Ibrahim", 215000, "BANK_TRANSFER", "SEED-TXN-003");
  await recordPayment("Blessing Umeh", 100000, "CASH", "SEED-TXN-004");

  // Results: one published subject (MTH, JSS 1A), one awaiting approval (ENG, JSS 1A), one draft (SCI, JSS 2A)
  const scoreRow = (index, base) => ({
    ca: Math.min(30, Math.round(base * 0.3) + (index % 4)),
    exam: Math.min(70, Math.round(base * 0.7) + ((index * 7) % 9) - 3),
  });
  const putResults = async (className, code, teacher, status, scores) => {
    const classroom = classes[className];
    const subject = subjects[code];
    const assessment = await prisma.assessment.create({
      data: { title: `${subject.name} — ${currentTerm.name}`, classId: classroom.id, subjectId: subject.id, termId: currentTerm.id },
    });
    const roster = rosterByClass[classroom.id];
    const bands = grading?.bands?.length ? grading.bands.map((band) => ({ minScore: Number(band.minScore), maxScore: Number(band.maxScore), grade: band.grade, remark: band.remark })) : DEFAULT_BANDS;
    const nowDate = new Date();
    for (let index = 0; index < roster.length; index += 1) {
      const { ca, exam } = scores[index % scores.length];
      const total = ca + exam;
      const band = bands.find((entry) => total >= entry.minScore && total <= entry.maxScore);
      await prisma.result.create({
        data: {
          assessmentId: assessment.id, studentId: roster[index].id, caScore: ca, examScore: exam, total,
          grade: band?.grade ?? null, remark: band?.remark ?? null,
          teacherRemark: band && total >= 70 ? "Consistent effort. Keep it up." : band && total < 50 ? "Needs more practice with guided exercises." : "Good effort this term.",
          status,
          submittedAt: status === "DRAFT" ? null : nowDate,
          reviewedById: ["APPROVED", "PUBLISHED"].includes(status) ? teacher.userId : null,
          reviewedAt: ["APPROVED", "PUBLISHED"].includes(status) ? nowDate : null,
          publishedAt: status === "PUBLISHED" ? nowDate : null,
        },
      });
    }
    return assessment;
  };
  await putResults("JSS 1A", "MTH", tMth, "PUBLISHED", [[27, 58], [23, 51], [19, 44], [28, 62], [16, 38], [25, 55]].map(([ca, exam]) => ({ ca, exam })));
  await putResults("JSS 1A", "ENG", tEng, "SUBMITTED", [24, 52, 21, 48, 26, 60].map((value, index) => scoreRow(index, value)));
  await putResults("JSS 2A", "SCI", tSci, "DRAFT", [22, 50, 25, 58, 19, 43, 27, 61, 23, 49, 20, 46].map((value, index) => scoreRow(index, value)));
  await putResults("Primary 5A", "MTH", tMth, "PUBLISHED", [27, 64, 25, 58, 23, 54, 26, 60].map((value, index) => scoreRow(index, value)));

  // Announcements, calendar events and inbox samples
  const admin = await prisma.user.findFirst({ where: { role: { name: "ADMIN" } } });
  await prisma.announcement.createMany({
    data: [
      { title: "Welcome back for the new term", body: "We are pleased to welcome all students and families back to school. Please ensure that fees are paid and that students arrive by 7:45 a.m. with complete uniforms and learning materials.", audience: "ALL", tag: "General", isPinned: true, status: "PUBLISHED", publishedAt: daysFromNow(-5), createdById: admin?.id },
      { title: "Parent–teacher meeting", body: "Parents and guardians are invited to meet the form teachers. The date and time are listed in the school calendar. Please come with any questions about your child's progress.", audience: "PARENTS", tag: "Event", isPinned: false, status: "PUBLISHED", publishedAt: daysFromNow(-3), createdById: admin?.id },
      { title: "Submit results for approval", body: "Teachers should complete continuous assessment and examination entries and submit them for approval before the end of the week.", audience: "TEACHERS", tag: "Academic", isPinned: false, status: "PUBLISHED", publishedAt: daysFromNow(-2), createdById: admin?.id },
      { title: "Draft notice for staff", body: "This draft is visible to administrators only until it is published.", audience: "TEACHERS", tag: "Internal", isPinned: false, status: "DRAFT", publishedAt: null, createdById: admin?.id },
    ],
  });
  await prisma.event.createMany({
    data: [
      { title: "Parent–teacher meeting", description: "Meet the form teachers and review progress so far.", location: "School hall", startDate: dateOnly(daysFromNow(7)), startTime: "10:00", type: "MEETING", audience: "ALL", createdById: admin?.id },
      { title: "Mid-term break", description: "School is closed for the mid-term break.", startDate: dateOnly(daysFromNow(14)), endDate: dateOnly(daysFromNow(16)), type: "HOLIDAY", audience: "ALL", createdById: admin?.id },
      { title: "Inter-house sports", description: "Athletics and team events at the school field.", location: "School field", startDate: dateOnly(daysFromNow(21)), startTime: "09:00", type: "EVENT", audience: "ALL", createdById: admin?.id },
      { title: "Examination week begins", description: "End-of-term examinations for all classes.", startDate: dateOnly(daysFromNow(35)), type: "EXAM", audience: "ALL", createdById: admin?.id },
    ],
  });
  await prisma.enquiry.create({
    data: { reference: await nextReference("enquiry", "CAIS-ENQ"), parentName: "Uche Okeke", email: "uche.okeke@example.com", phone: "+234 804 000 0004", studentName: "Somto Okeke", desiredClass: "JSS 1", message: "Please share information about admission into JSS 1 and the documents required." },
  });
  await prisma.contactMessage.create({
    data: { reference: await nextReference("message", "CAIS-MSG"), name: "Grace Bello", email: "grace.bello@example.com", subject: "School bus route", message: "Does the school bus cover the Phase 2 area of Gwagwalada?" },
  });

  // Welcome notifications for demo portal users
  const parentUsers = await prisma.parent.findMany({ where: { userId: { not: null } }, select: { userId: true } });
  await prisma.notification.createMany({
    data: parentUsers.map((entry) => ({
      userId: entry.userId,
      type: "RESULT",
      title: "Mathematics results published",
      body: "Mathematics results for the current term are now available in the Parent Portal.",
      link: "/portal/dashboard",
    })),
  });

  console.log("✔ Demo data created");
  console.log("  Demo teacher sign-in:  teacher1@school.test / Teacher#2026 (and teacher2–4@school.test)");
  console.log("  Demo parent sign-in:   parent1@school.test / Parent#2026 (and parent2–3@school.test)");
}

async function main() {
  await prisma.$connect();
  await ensureSequences();
  await seedRolesAndPermissions();
  await seedAdmin();
  await seedGrading();
  if (config.seedDemoData) await seedDemo();
  console.log("Seed complete.");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
