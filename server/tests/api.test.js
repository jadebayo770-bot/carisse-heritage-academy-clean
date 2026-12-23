/**
 * End-to-end API tests for the School Management System.
 *
 * Runs against a real PostgreSQL test database (see .env.test.example) that is
 * reset and seeded by `npm test` before this file starts. Tests run in order
 * and build on each other: administrator creates the academic structure,
 * accounts and records; teachers and parents then use their own portals.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { ensureSequences } from "../src/lib/sequences.js";

const app = createApp();
const WEB = { "X-Requested-With": "cais-web" };
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || "admin@test.local";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || "TestAdmin#2026";

const iso = (offsetDays) => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
};
const today = iso(0);
const monthKey = today.slice(0, 7);

function expectStatus(res, status, label) {
  assert.equal(res.status, status, `${label}: expected HTTP ${status}, got ${res.status} — ${JSON.stringify(res.body).slice(0, 500)}`);
  return res.body;
}
function login(agent, identifier, password) {
  return agent.post("/api/auth/login").set(WEB).send({ identifier, password });
}
// Some records outside a user's scope are hidden with 404 (so their existence is not revealed), others with 403.
function expectBlocked(res, label) {
  assert.ok([403, 404].includes(res.status), `${label}: expected HTTP 403 or 404, got ${res.status} — ${JSON.stringify(res.body).slice(0, 300)}`);
  assert.ok(res.body && res.body.message, `${label}: blocked request should return an error message`);
  return res.body;
}

const admin = request.agent(app);
const teacher = request.agent(app);
const parent = request.agent(app);
const parent2 = request.agent(app);
const parent3 = request.agent(app);

const S = {};

// The production entry point creates the reference-number sequences at start-up;
// tests build the app directly, so create them here before any records are added.
before(async () => {
  await ensureSequences();
});

after(async () => {
  await prisma.$disconnect();
});

/* ------------------------------------------------------------------ health */

test("0. Health check works and unsafe requests need the client header (CSRF hardening)", async () => {
  const health = await request(app).get("/api/health");
  assert.equal(expectStatus(health, 200, "health").status, "ok");

  const noHeader = await request(app).post("/api/auth/login").send({ identifier: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  assert.equal(expectStatus(noHeader, 403, "login without client header").code, "CSRF_HEADER_MISSING");
});

/* ------------------------------------------------------- 1. admin sign-in */

test("1. An administrator can log in and reach the admin portal", async () => {
  const wrong = await login(admin, ADMIN_EMAIL, "NotThePassword#1");
  expectStatus(wrong, 401, "wrong password");

  const ok = await login(admin, ADMIN_EMAIL, ADMIN_PASSWORD);
  const body = expectStatus(ok, 200, "admin login");
  assert.equal(body.user.role, "ADMIN");
  assert.equal(body.user.email, ADMIN_EMAIL);
  assert.ok(Array.isArray(body.user.permissions) && body.user.permissions.includes("portal.admin"));
  assert.equal(body.user.mustChangePassword, false);
  const cookie = (ok.headers["set-cookie"] ?? []).join(";");
  assert.match(cookie, /cais_session=/);
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
  assert.ok(!JSON.stringify(body).includes("passwordHash"), "login response must not include password hashes");

  const me = await admin.get("/api/auth/me").set(WEB);
  assert.equal(expectStatus(me, 200, "auth/me").user.role, "ADMIN");

  const overview = await admin.get("/api/admin/overview").set(WEB);
  const data = expectStatus(overview, 200, "admin overview");
  assert.equal(data.counts.students, 0);
  assert.equal(data.counts.teachers, 0);
  assert.equal(data.counts.parents, 0);
  assert.equal(data.currentSession, null);
});

/* ------------------------------------------------- academic configuration */

test("Setup: administrator configures session, term, subjects and classes", async () => {
  const session = expectStatus(
    await admin.post("/api/admin/academics/sessions").set(WEB).send({ name: "2026/2027", startDate: iso(-60), endDate: iso(300), isCurrent: true }),
    201,
    "create session",
  );
  S.sessionId = session.item.id;

  const term = expectStatus(
    await admin
      .post("/api/admin/academics/terms")
      .set(WEB)
      .send({ sessionId: S.sessionId, name: "First Term", sequence: 1, startDate: iso(-30), endDate: iso(60), isCurrent: true }),
    201,
    "create term",
  );
  S.termId = term.item.id;

  const mth = expectStatus(await admin.post("/api/admin/academics/subjects").set(WEB).send({ code: "MTH", name: "Mathematics", stage: "Junior Secondary" }), 201, "create subject MTH");
  S.subjectId = mth.item.id;
  expectStatus(await admin.post("/api/admin/academics/subjects").set(WEB).send({ code: "ENG", name: "English Language" }), 201, "create subject ENG");
  const duplicateSubject = await admin.post("/api/admin/academics/subjects").set(WEB).send({ code: "MTH", name: "Mathematics Again" });
  expectStatus(duplicateSubject, 409, "duplicate subject code");

  const classA = expectStatus(
    await admin.post("/api/admin/classes").set(WEB).send({ name: "JSS 1A", stage: "Junior Secondary", level: "JSS 1", capacity: 30, room: "Room 12" }),
    201,
    "create class JSS 1A",
  );
  S.classAId = classA.item.id;
  const classB = expectStatus(await admin.post("/api/admin/classes").set(WEB).send({ name: "SSS 1A", stage: "Senior Secondary", level: "SS 1", capacity: 30 }), 201, "create class SSS 1A");
  S.classBId = classB.item.id;
  const duplicateClass = await admin.post("/api/admin/classes").set(WEB).send({ name: "JSS 1A", stage: "Junior Secondary" });
  expectStatus(duplicateClass, 409, "duplicate class name");

  const classes = await admin.get("/api/admin/classes").set(WEB);
  assert.equal(expectStatus(classes, 200, "list classes").items.length, 2);
  assert.equal(classes.body.sessionName, "2026/2027");
});

/* -------------------------------------------- 3. teacher account creation */

test("3. An administrator can create a teacher account, assign a subject and the teacher can sign in", async () => {
  const created = await admin.post("/api/admin/teachers").set(WEB).send({
    firstName: "Tunde",
    lastName: "Okoro",
    email: "teacher@test.local",
    phone: "08030000001",
    gender: "MALE",
    qualification: "B.Sc. Mathematics",
    createAccount: true,
  });
  const body = expectStatus(created, 201, "register teacher");
  S.teacherId = body.teacher.id;
  S.teacherTempPassword = body.account.temporaryPassword;
  assert.ok(S.teacherTempPassword.length >= 10, "temporary password must be returned once");
  assert.ok(!JSON.stringify(body).includes("passwordHash"), "teacher response must not include password hashes");
  assert.equal(body.teacher.account.email, "teacher@test.local");

  const list = await admin.get("/api/admin/teachers?search=Okoro").set(WEB);
  const rows = expectStatus(list, 200, "search teachers");
  assert.equal(rows.items.length, 1);
  assert.equal(rows.items[0].email, "teacher@test.local");
  assert.ok(!JSON.stringify(rows).includes("passwordHash"));

  const first = await login(teacher, "teacher@test.local", S.teacherTempPassword);
  const firstBody = expectStatus(first, 200, "teacher login with temporary password");
  assert.equal(firstBody.user.role, "TEACHER");
  assert.equal(firstBody.user.mustChangePassword, true);

  const shortPassword = await teacher.post("/api/auth/change-password").set(WEB).send({ currentPassword: S.teacherTempPassword, newPassword: "short" });
  expectStatus(shortPassword, 422, "weak new password rejected");

  const changed = await teacher.post("/api/auth/change-password").set(WEB).send({ currentPassword: S.teacherTempPassword, newPassword: "Teacher#Test2026" });
  expectStatus(changed, 200, "teacher changes password");
  const me = await teacher.get("/api/auth/me").set(WEB);
  assert.equal(expectStatus(me, 200, "teacher me").user.mustChangePassword, false);

  const assign = await admin.post(`/api/admin/classes/${S.classAId}/subjects`).set(WEB).send({ subjectId: S.subjectId, teacherId: S.teacherId });
  expectStatus(assign, 201, "assign Mathematics to JSS 1A teacher");
});

/* ----------------------------------------- 2. student registration (admin) */

test("2. An administrator can register students, search them and see their profile", async () => {
  const s1 = await admin.post("/api/admin/students").set(WEB).send({ firstName: "Ada", lastName: "Pupil", gender: "FEMALE", dateOfBirth: "2014-03-01", classId: S.classAId });
  const b1 = expectStatus(s1, 201, "register Ada");
  S.student1 = { id: b1.student.id, admissionNumber: b1.student.admissionNumber };
  assert.match(S.student1.admissionNumber, /^ADM-/);

  const s2 = await admin.post("/api/admin/students").set(WEB).send({ firstName: "Bola", lastName: "Pupil", gender: "MALE", classId: S.classAId });
  S.student2 = { id: expectStatus(s2, 201, "register Bola").student.id };

  const s3 = await admin.post("/api/admin/students").set(WEB).send({ firstName: "Caro", lastName: "Other", gender: "FEMALE", classId: S.classBId });
  S.student3 = { id: expectStatus(s3, 201, "register Caro").student.id };

  const invalid = await admin.post("/api/admin/students").set(WEB).send({ firstName: "", lastName: "Nobody", gender: "FEMALE" });
  const invalidBody = expectStatus(invalid, 422, "student validation");
  assert.ok(invalidBody.fields.firstName, "validation error names the field");

  const duplicate = await admin.post("/api/admin/students").set(WEB).send({
    firstName: "Copy",
    lastName: "Pupil",
    gender: "MALE",
    admissionNumber: S.student1.admissionNumber,
  });
  expectStatus(duplicate, 409, "duplicate admission number");

  const search = await admin.get("/api/admin/students?search=Ada").set(WEB);
  const found = expectStatus(search, 200, "search students");
  assert.equal(found.items.length, 1);
  assert.equal(found.items[0].admissionNumber, S.student1.admissionNumber);
  assert.equal(found.items[0].className, "JSS 1A");

  const updated = await admin.patch(`/api/admin/students/${S.student2.id}`).set(WEB).send({ address: "12 Test Street, Abuja" });
  expectStatus(updated, 200, "update student");
  const profile = await admin.get(`/api/admin/students/${S.student1.id}`).set(WEB);
  const detail = expectStatus(profile, 200, "student profile");
  assert.equal(detail.student.admissionNumber, S.student1.admissionNumber);
  assert.equal(detail.student.enrolments[0].className, "JSS 1A");
  assert.equal(detail.student.enrolments[0].sessionName, "2026/2027");
});

/* ------------------------------------------ 4. parent account creation */

test("4. An administrator can create parent accounts linked to children (including a parent with two children)", async () => {
  const p1 = await admin.post("/api/admin/parents").set(WEB).send({
    firstName: "Ngozi",
    lastName: "Pupil",
    email: "parent@test.local",
    phone: "08030000002",
    occupation: "Trader",
    createAccount: true,
    children: [{ studentId: S.student1.id, relationship: "Mother", isPrimary: true }],
  });
  const b1 = expectStatus(p1, 201, "register parent 1");
  S.parent1Id = b1.parent.id;
  S.parentTempPassword = b1.account.temporaryPassword;
  assert.equal(b1.parent.children.length, 1);
  assert.equal(b1.parent.children[0].studentId, S.student1.id);
  assert.ok(!JSON.stringify(b1).includes("passwordHash"));

  const p2 = await admin.post("/api/admin/parents").set(WEB).send({
    firstName: "Femi",
    lastName: "Other",
    email: "parent2@test.local",
    phone: "08030000003",
    createAccount: true,
    children: [{ studentId: S.student3.id, relationship: "Father", isPrimary: true }],
  });
  const b2 = expectStatus(p2, 201, "register parent 2");
  S.parent2Id = b2.parent.id;
  S.parent2TempPassword = b2.account.temporaryPassword;

  // A second child under the same parent account.
  const link = await admin.post(`/api/admin/parents/${S.parent2Id}/students`).set(WEB).send({ studentId: S.student2.id, relationship: "Guardian", isPrimary: false });
  expectStatus(link, 201, "link second child to parent 2");

  // Parent 1 signs in with the temporary password and chooses a new one.
  const pLogin = await login(parent, "parent@test.local", S.parentTempPassword);
  const pBody = expectStatus(pLogin, 200, "parent 1 login");
  assert.equal(pBody.user.role, "PARENT");
  assert.equal(pBody.user.mustChangePassword, true);
  expectStatus(await parent.post("/api/auth/change-password").set(WEB).send({ currentPassword: S.parentTempPassword, newPassword: "Parent#Test2026" }), 200, "parent 1 changes password");

  // Parent 2 also signs in to prove multiple children under one account.
  expectStatus(await login(parent2, "parent2@test.local", S.parent2TempPassword), 200, "parent 2 login");
  expectStatus(await parent2.post("/api/auth/change-password").set(WEB).send({ currentPassword: S.parent2TempPassword, newPassword: "ParentTwo#Test2026" }), 200, "parent 2 changes password");
  const children = expectStatus(await parent2.get("/api/parent/children").set(WEB), 200, "parent 2 children");
  assert.equal(children.items.length, 2);
  assert.deepEqual(children.items.map((c) => c.id).sort((a, b) => a - b), [S.student2.id, S.student3.id].sort((a, b) => a - b));

  // A third parent account stays with its temporary password for the reset test.
  const p3 = await admin.post("/api/admin/parents").set(WEB).send({
    firstName: "Reset",
    lastName: "Tester",
    email: "reset@test.local",
    phone: "08030000004",
    createAccount: true,
    children: [{ studentId: S.student3.id, relationship: "Aunt" }],
  });
  const b3 = expectStatus(p3, 201, "register parent 3");
  S.parent3TempPassword = b3.account.temporaryPassword;

  const duplicateParent = await admin.post("/api/admin/parents").set(WEB).send({ firstName: "Ngozi", lastName: "Pupil", email: "parent@test.local", phone: "08030000002", createAccount: false });
  expectStatus(duplicateParent, 409, "duplicate parent email");
});

/* --------------------------------------------- 5. parent views child info */

test("5. A parent can log in and view only their own child's information", async () => {
  const children = expectStatus(await parent.get("/api/parent/children").set(WEB), 200, "parent children");
  assert.equal(children.items.length, 1);
  assert.equal(children.items[0].id, S.student1.id);
  assert.equal(children.items[0].admissionNumber, S.student1.admissionNumber);
  assert.equal(children.items[0].className, "JSS 1A");

  const profile = expectStatus(await parent.get(`/api/parent/children/${S.student1.id}`).set(WEB), 200, "child profile");
  assert.equal(profile.child.id, S.student1.id);
  assert.ok(profile.guardians.some((g) => g.name === "Ngozi Pupil" && g.isPrimary));

  const overview = expectStatus(await parent.get("/api/parent/overview").set(WEB), 200, "parent overview");
  assert.equal(overview.parent.email, "parent@test.local");
  assert.equal(overview.totals.children, 1);
  assert.equal(overview.children[0].id, S.student1.id);

  // New child: no attendance, no results, no fees, no assignments yet.
  assert.deepEqual(expectStatus(await parent.get(`/api/parent/children/${S.student1.id}/attendance`).set(WEB), 200, "child attendance").records, []);
  assert.deepEqual(expectStatus(await parent.get(`/api/parent/children/${S.student1.id}/results`).set(WEB), 200, "child results").results, []);
  const fees = expectStatus(await parent.get(`/api/parent/children/${S.student1.id}/fees`).set(WEB), 200, "child fees");
  assert.equal(fees.summary.outstanding, 0);
  assert.deepEqual(fees.invoices, []);
  assert.deepEqual(expectStatus(await parent.get(`/api/parent/children/${S.student1.id}/assignments`).set(WEB), 200, "child assignments").items, []);
});

/* -------------------------------------- 6. teacher's assigned classes */

test("6. A teacher can log in and access only assigned classes", async () => {
  const classes = expectStatus(await teacher.get("/api/teacher/classes").set(WEB), 200, "teacher classes");
  assert.equal(classes.currentTermId, S.termId);
  assert.deepEqual(classes.items.map((c) => c.id), [S.classAId]);
  assert.ok(classes.teachingSubjects.some((s) => s.classId === S.classAId && s.subjectId === S.subjectId));

  const students = expectStatus(await teacher.get(`/api/teacher/classes/${S.classAId}/students`).set(WEB), 200, "class roster");
  assert.equal(students.class.name, "JSS 1A");
  assert.equal(students.items.length, 2);
  assert.deepEqual(students.items.map((s) => s.id).sort((a, b) => a - b), [S.student1.id, S.student2.id].sort((a, b) => a - b));

  const overview = expectStatus(await teacher.get("/api/teacher/overview").set(WEB), 200, "teacher overview");
  assert.equal(overview.stats.classes, 1);
  assert.equal(overview.stats.students, 2);

  // Unassigned class is blocked at the API level, not only in the UI (hidden as "not found").
  const blockedRoster = await teacher.get(`/api/teacher/classes/${S.classBId}/students`).set(WEB);
  expectBlocked(blockedRoster, "unassigned class roster");
  assert.equal(blockedRoster.status, 404, "unassigned class is hidden, not just refused");
});

/* -------------------------------------------- 7. attendance recording */

test("7. A teacher can record, edit and report attendance for an assigned class", async () => {
  const future = await teacher
    .post("/api/teacher/attendance")
    .set(WEB)
    .send({ classId: S.classAId, date: iso(3), records: [{ studentId: S.student1.id, status: "PRESENT" }, { studentId: S.student2.id, status: "PRESENT" }] });
  expectStatus(future, 422, "future attendance date rejected");

  const saved = await teacher
    .post("/api/teacher/attendance")
    .set(WEB)
    .send({
      classId: S.classAId,
      date: today,
      records: [
        { studentId: S.student1.id, status: "PRESENT" },
        { studentId: S.student2.id, status: "ABSENT", note: "Sick" },
      ],
    });
  const savedBody = expectStatus(saved, 201, "record attendance");
  assert.equal(savedBody.counts.present, 1);
  assert.equal(savedBody.counts.absent, 1);
  assert.equal(savedBody.updated, false);

  const board = expectStatus(await teacher.get(`/api/teacher/attendance?classId=${S.classAId}&date=${today}`).set(WEB), 200, "attendance register");
  assert.equal(board.alreadyRecorded, true);
  assert.equal(board.students.find((s) => s.id === S.student1.id).status, "PRESENT");
  assert.equal(board.students.find((s) => s.id === S.student2.id).status, "ABSENT");
  assert.equal(board.students.find((s) => s.id === S.student2.id).note, "Sick");

  // Edit the register: late counts as attended, Bola arrives.
  const updated = await teacher
    .post("/api/teacher/attendance")
    .set(WEB)
    .send({
      classId: S.classAId,
      date: today,
      records: [
        { studentId: S.student1.id, status: "LATE", note: "Arrived 8:10" },
        { studentId: S.student2.id, status: "PRESENT" },
      ],
    });
  const updatedBody = expectStatus(updated, 200, "update attendance register");
  assert.equal(updatedBody.updated, true);
  assert.equal(updatedBody.counts.late, 1);
  assert.equal(updatedBody.counts.present, 1);

  const report = expectStatus(await teacher.get(`/api/teacher/attendance/report?classId=${S.classAId}&month=${monthKey}`).set(WEB), 200, "attendance report");
  assert.equal(report.students.length, 2);
  assert.ok(report.students.every((s) => s.total === 1 && s.rate === 100));

  const parentView = expectStatus(await parent.get(`/api/parent/children/${S.student1.id}/attendance`).set(WEB), 200, "parent attendance view");
  assert.equal(parentView.records.length, 1);
  assert.equal(parentView.records[0].status, "LATE");
  assert.equal(parentView.records[0].date, today);
  assert.equal(parentView.total.rate, 100);
});

/* ------------------------------------------ 8. teacher enters results */

test("8. A teacher can save draft results, with automatic grades, then submit them for approval", async () => {
  const query = `classId=${S.classAId}&subjectId=${S.subjectId}&termId=${S.termId}`;
  const initial = expectStatus(await teacher.get(`/api/teacher/results?${query}`).set(WEB), 200, "results board");
  assert.equal(initial.locked, false);
  assert.equal(initial.students.length, 2);
  assert.ok(initial.students.every((s) => s.result === null));

  const outOfRange = await teacher
    .post("/api/teacher/results/draft")
    .set(WEB)
    .send({ classId: S.classAId, subjectId: S.subjectId, termId: S.termId, rows: [{ studentId: S.student1.id, caScore: 45, examScore: 61 }] });
  const outBody = expectStatus(outOfRange, 422, "CA score above maximum");
  assert.ok(outBody.fields[`ca-${S.student1.id}`], "score error identifies the student row");

  const draft = await teacher
    .post("/api/teacher/results/draft")
    .set(WEB)
    .send({
      classId: S.classAId,
      subjectId: S.subjectId,
      termId: S.termId,
      rows: [
        { studentId: S.student1.id, caScore: 26, examScore: 61, teacherRemark: "Excellent work" },
        { studentId: S.student2.id, caScore: 18, examScore: 42, teacherRemark: "Keep practising" },
      ],
    });
  const draftBody = expectStatus(draft, 200, "save draft results");
  assert.equal(draftBody.locked, false);
  const ada = draftBody.students.find((s) => s.id === S.student1.id).result;
  const bola = draftBody.students.find((s) => s.id === S.student2.id).result;
  assert.equal(ada.total, 87);
  assert.equal(ada.grade, "A");
  assert.equal(ada.status, "DRAFT");
  assert.equal(ada.teacherRemark, "Excellent work");
  assert.equal(bola.total, 60);
  assert.equal(bola.grade, "C");

  // Drafts are invisible to parents.
  assert.deepEqual(expectStatus(await parent.get(`/api/parent/children/${S.student1.id}/results`).set(WEB), 200, "parent results before submit").results, []);

  const submit = await teacher.post("/api/teacher/results/submit").set(WEB).send({ classId: S.classAId, subjectId: S.subjectId, termId: S.termId });
  const submitBody = expectStatus(submit, 200, "submit results");
  assert.deepEqual(submitBody.statuses, ["SUBMITTED"]);
  assert.equal(submitBody.locked, true);
  S.assessmentId = submitBody.assessmentId;

  const editAfterSubmit = await teacher
    .post("/api/teacher/results/draft")
    .set(WEB)
    .send({ classId: S.classAId, subjectId: S.subjectId, termId: S.termId, rows: [{ studentId: S.student1.id, caScore: 10, examScore: 10 }] });
  expectStatus(editAfterSubmit, 409, "submitted results are locked for the teacher");

  assert.deepEqual(expectStatus(await parent.get(`/api/parent/children/${S.student1.id}/results`).set(WEB), 200, "parent results while awaiting approval").results, []);
});

/* --------------------------------- 9. admin review, approve & publish */

test("9. An administrator can review, approve and publish submitted results", async () => {
  const queue = expectStatus(await admin.get("/api/admin/results?status=SUBMITTED").set(WEB), 200, "submitted results queue");
  const row = queue.items.find((item) => item.id === S.assessmentId);
  assert.ok(row, "submitted assessment appears in the admin queue");
  assert.equal(row.status, "SUBMITTED");
  assert.equal(row.entries, 2);
  assert.equal(row.subjectName, "Mathematics");
  assert.equal(row.className, "JSS 1A");

  const board = expectStatus(await admin.get(`/api/admin/results/assessment/${S.assessmentId}`).set(WEB), 200, "assessment board");
  assert.equal(board.assessment.status, "SUBMITTED");
  assert.equal(board.results.length, 2);
  assert.equal(board.permissions.canApprove, true);
  assert.equal(board.permissions.canPublish, false);

  const earlyPublish = await admin.post(`/api/admin/results/assessment/${S.assessmentId}/publish`).set(WEB);
  expectStatus(earlyPublish, 409, "cannot publish before approval");

  const approved = await admin.post(`/api/admin/results/assessment/${S.assessmentId}/approve`).set(WEB);
  const approvedBody = expectStatus(approved, 200, "approve results");
  assert.equal(approvedBody.assessment.status, "APPROVED");
  assert.ok(approvedBody.results.every((r) => r.status === "APPROVED"));
  assert.equal(approvedBody.permissions.canPublish, true);

  // Approved but not yet published: still hidden from parents.
  assert.deepEqual(expectStatus(await parent.get(`/api/parent/children/${S.student1.id}/results`).set(WEB), 200, "parent results after approval only").results, []);

  const published = await admin.post(`/api/admin/results/assessment/${S.assessmentId}/publish`).set(WEB);
  const publishedBody = expectStatus(published, 200, "publish results");
  assert.equal(publishedBody.assessment.status, "PUBLISHED");
  assert.ok(publishedBody.results.every((r) => r.status === "PUBLISHED" && r.publishedAt));

  const again = await admin.post(`/api/admin/results/assessment/${S.assessmentId}/publish`).set(WEB);
  expectStatus(again, 409, "cannot publish twice");

  const boardAgain = expectStatus(await admin.get(`/api/admin/results/assessment/${S.assessmentId}`).set(WEB), 200, "board after publish");
  assert.equal(boardAgain.summary.average, 73.5);
  assert.equal(boardAgain.permissions.canApprove, false);
  assert.equal(boardAgain.permissions.canPublish, false);
});

/* -------------------------------------- 10. parent views published results */

test("10. Parents can view published results for their own children only", async () => {
  const results = expectStatus(await parent.get(`/api/parent/children/${S.student1.id}/results`).set(WEB), 200, "parent published results");
  assert.equal(results.terms.length, 1);
  assert.equal(results.term.name, "First Term");
  assert.equal(results.results.length, 1);
  const mth = results.results[0];
  assert.equal(mth.subject, "Mathematics");
  assert.equal(mth.caScore, 26);
  assert.equal(mth.examScore, 61);
  assert.equal(mth.total, 87);
  assert.equal(mth.grade, "A");
  assert.equal(mth.teacherRemark, "Excellent work");
  assert.equal(results.average, 87);
  assert.equal(results.bestGrade, "A");

  // Second parent sees only their own children's results (Bola: 60 / C, Caro: none).
  const bolaResults = expectStatus(await parent2.get(`/api/parent/children/${S.student2.id}/results`).set(WEB), 200, "second parent results for Bola");
  assert.equal(bolaResults.results.length, 1);
  assert.equal(bolaResults.results[0].total, 60);
  assert.equal(bolaResults.results[0].grade, "C");
  const caroResults = expectStatus(await parent2.get(`/api/parent/children/${S.student3.id}/results`).set(WEB), 200, "second parent results for Caro");
  assert.deepEqual(caroResults.results, []);
});

/* --------------------------------------------- 11. fees and payments */

test("11. Fee records can be created and payments recorded, receipted and reversed", async () => {
  const structure = await admin.post("/api/admin/fees/structures").set(WEB).send({
    title: "First Term Fees 2026/2027",
    termId: S.termId,
    classId: S.classAId,
    dueDate: iso(14),
    notes: "Pay before the end of the term",
    items: [
      { name: "Tuition", amount: 50000 },
      { name: "Books and stationery", amount: 10000 },
    ],
  });
  const structureBody = expectStatus(structure, 201, "create fee structure");
  assert.equal(structureBody.invoicesCreated, 2);
  assert.equal(structureBody.item.total, 60000);
  S.structureId = structureBody.item.id;

  const duplicateStructure = await admin.post("/api/admin/fees/structures").set(WEB).send({ title: "Duplicate", termId: S.termId, classId: S.classAId, items: [{ name: "Tuition", amount: 1000 }] });
  expectStatus(duplicateStructure, 409, "duplicate structure for class and term");

  const invoices = expectStatus(await admin.get(`/api/admin/fees/invoices?search=Ada&termId=${S.termId}`).set(WEB), 200, "invoice search");
  assert.equal(invoices.items.length, 1);
  const invoice = invoices.items[0];
  S.invoiceId = invoice.id;
  assert.equal(invoice.totalAmount, 60000);
  assert.equal(invoice.paidAmount, 0);
  assert.equal(invoice.balance, 60000);
  assert.equal(invoice.status, "UNPAID");

  const parentFees = expectStatus(await parent.get(`/api/parent/children/${S.student1.id}/fees`).set(WEB), 200, "parent fees before payment");
  assert.equal(parentFees.summary.invoiced, 60000);
  assert.equal(parentFees.summary.outstanding, 60000);
  assert.equal(parentFees.invoices.length, 1);

  // Parents cannot record payments.
  const parentPay = await parent.post("/api/admin/fees/payments").set(WEB).send({ invoiceId: S.invoiceId, amount: 1000, method: "CASH" });
  expectStatus(parentPay, 403, "parent cannot record a payment");

  const first = await admin.post("/api/admin/fees/payments").set(WEB).send({ invoiceId: S.invoiceId, amount: 25000, method: "BANK_TRANSFER", reference: "TRF-001", notes: "First instalment" });
  const firstBody = expectStatus(first, 201, "record first payment");
  assert.match(firstBody.payment.receiptNumber, /^RCT-/);
  assert.equal(firstBody.invoice.balance, 35000);
  assert.equal(firstBody.invoice.status, "PARTIAL");
  S.payment1Id = firstBody.payment.id;
  assert.equal(firstBody.receipt.receiptNumber, firstBody.payment.receiptNumber);
  assert.equal(firstBody.receipt.studentName, "Ada Pupil");

  const overpay = await admin.post("/api/admin/fees/payments").set(WEB).send({ invoiceId: S.invoiceId, amount: 40000, method: "CASH" });
  expectStatus(overpay, 422, "payment above outstanding balance rejected");

  const second = await admin.post("/api/admin/fees/payments").set(WEB).send({ invoiceId: S.invoiceId, amount: 35000, method: "CASH" });
  const secondBody = expectStatus(second, 201, "record balance payment");
  assert.equal(secondBody.invoice.balance, 0);
  assert.equal(secondBody.invoice.status, "PAID");
  S.payment2Id = secondBody.payment.id;
  S.receipt2Id = secondBody.payment.receiptId;
  S.receipt2Number = secondBody.payment.receiptNumber;
  assert.match(S.receipt2Number, /^RCT-/);

  const extra = await admin.post("/api/admin/fees/payments").set(WEB).send({ invoiceId: S.invoiceId, amount: 1000, method: "CASH" });
  expectStatus(extra, 409, "payment on a fully paid invoice rejected");

  const paidFees = expectStatus(await parent.get(`/api/parent/children/${S.student1.id}/fees`).set(WEB), 200, "parent fees after payment");
  assert.equal(paidFees.summary.invoiced, 60000);
  assert.equal(paidFees.summary.paid, 60000);
  assert.equal(paidFees.summary.outstanding, 0);
  assert.equal(paidFees.invoices[0].status, "PAID");
  assert.equal(paidFees.invoices[0].payments.length, 2);

  const receipt = expectStatus(await parent.get(`/api/parent/receipts/${S.receipt2Id}`).set(WEB), 200, "parent receipt");
  assert.equal(receipt.receipt.receiptNumber, S.receipt2Number);
  assert.equal(receipt.receipt.studentName, "Ada Pupil");
  assert.equal(receipt.receipt.amount, 35000);

  const adminReceipt = expectStatus(await admin.get(`/api/admin/fees/receipts/${S.receipt2Id}`).set(WEB), 200, "admin receipt");
  assert.equal(adminReceipt.receipt.receiptNumber, S.receipt2Number);

  // Another parent cannot open this family's receipt.
  expectStatus(await parent2.get(`/api/parent/receipts/${S.receipt2Id}`).set(WEB), 404, "other parent's receipt is hidden");

  const reverse = await admin.post(`/api/admin/fees/payments/${S.payment2Id}/reverse`).set(WEB).send({ reason: "Cash count did not match the receipt" });
  const reverseBody = expectStatus(reverse, 200, "reverse payment");
  assert.equal(reverseBody.invoice.balance, 35000);
  assert.equal(reverseBody.invoice.status, "PARTIAL");
  expectStatus(await admin.post(`/api/admin/fees/payments/${S.payment2Id}/reverse`).set(WEB).send({ reason: "Again" }), 409, "cannot reverse twice");

  const afterReverse = expectStatus(await parent.get(`/api/parent/children/${S.student1.id}/fees`).set(WEB), 200, "parent fees after reversal");
  assert.equal(afterReverse.summary.paid, 25000);
  assert.equal(afterReverse.summary.outstanding, 35000);
  assert.equal(afterReverse.invoices[0].status, "PARTIAL");

  const summary = expectStatus(await admin.get("/api/admin/fees/summary").set(WEB), 200, "fees summary");
  assert.ok(summary && typeof summary === "object");
  const payments = expectStatus(await admin.get("/api/admin/fees/payments?search=Ada").set(WEB), 200, "payment history");
  assert.ok(payments.items.length >= 2);
});

/* ------------------------------------------- 12. announcements & events */

test("12. Announcements are published and only visible to their intended audience", async () => {
  const parentsNotice = expectStatus(
    await admin.post("/api/admin/announcements").set(WEB).send({ title: "Parents meeting on Friday", body: "All parents are invited to meet the form teacher at 10:00 in the school hall.", audience: "PARENTS", tag: "Event", isPinned: true, publish: true }),
    201,
    "publish parents announcement",
  );
  assert.equal(parentsNotice.item.status, "PUBLISHED");
  S.parentsNoticeId = parentsNotice.item.id;

  const staffNotice = expectStatus(
    await admin.post("/api/admin/announcements").set(WEB).send({ title: "Staff briefing", body: "Teachers should submit their lesson notes before Wednesday.", audience: "TEACHERS", publish: true }),
    201,
    "publish teachers announcement",
  );
  assert.equal(staffNotice.item.status, "PUBLISHED");

  const draft = expectStatus(
    await admin.post("/api/admin/announcements").set(WEB).send({ title: "Draft internal note", body: "This notice is not visible until it is published.", audience: "ALL", publish: false }),
    201,
    "save draft announcement",
  );
  assert.equal(draft.item.status, "DRAFT");
  S.draftNoticeId = draft.item.id;

  const adminList = expectStatus(await admin.get("/api/admin/announcements").set(WEB), 200, "admin announcements");
  assert.equal(adminList.items.length, 3);

  const parentList = expectStatus(await parent.get("/api/parent/announcements?page=1").set(WEB), 200, "parent announcements");
  const parentTitles = parentList.items.map((a) => a.title);
  assert.ok(parentTitles.includes("Parents meeting on Friday"));
  assert.ok(!parentTitles.includes("Staff briefing"), "teacher-only notice must not reach parents");
  assert.ok(!parentTitles.includes("Draft internal note"), "drafts must not reach parents");
  assert.ok(parentList.pagination && parentList.pagination.page === 1 && parentList.pagination.total >= 1);

  const parentOverview = expectStatus(await parent.get("/api/parent/overview").set(WEB), 200, "parent overview announcements");
  assert.ok(parentOverview.announcements.some((a) => a.title === "Parents meeting on Friday"));

  const teacherList = expectStatus(await teacher.get("/api/teacher/announcements?page=1").set(WEB), 200, "teacher announcements");
  const teacherTitles = teacherList.items.map((a) => a.title);
  assert.ok(teacherTitles.includes("Staff briefing"));
  assert.ok(!teacherTitles.includes("Parents meeting on Friday"), "parent-only notice must not reach teachers");
  assert.ok(!teacherTitles.includes("Draft internal note"));
  assert.ok(teacherList.pagination && teacherList.pagination.page === 1 && teacherList.pagination.total >= 1);

  // Publishing the draft makes it visible; unpublishing hides it again.
  expectStatus(await admin.post(`/api/admin/announcements/${S.draftNoticeId}/publish`).set(WEB), 200, "publish draft");
  assert.ok(expectStatus(await parent.get("/api/parent/announcements").set(WEB), 200, "parent announcements after publish").items.some((a) => a.title === "Draft internal note"));
  expectStatus(await admin.post(`/api/admin/announcements/${S.draftNoticeId}/unpublish`).set(WEB), 200, "unpublish notice");
  assert.ok(!expectStatus(await parent.get("/api/parent/announcements").set(WEB), 200, "parent announcements after unpublish").items.some((a) => a.title === "Draft internal note"));

  // Calendar events respect audience too.
  expectStatus(
    await admin.post("/api/admin/events").set(WEB).send({ title: "Inter-house sports", description: "Athletics and team events.", location: "School field", startDate: iso(10), startTime: "09:00", type: "EVENT", audience: "ALL" }),
    201,
    "create school event",
  );
  expectStatus(await admin.post("/api/admin/events").set(WEB).send({ title: "Staff-only training", startDate: iso(5), type: "MEETING", audience: "TEACHERS" }), 201, "create staff event");

  const parentEvents = expectStatus(await parent.get("/api/parent/events").set(WEB), 200, "parent events");
  const parentEventTitles = parentEvents.items.map((e) => e.title);
  assert.ok(parentEventTitles.includes("Inter-house sports"));
  assert.ok(!parentEventTitles.includes("Staff-only training"));
  assert.ok(parentEvents.upcoming.some((e) => e.title === "Inter-house sports"));

  const teacherEvents = expectStatus(await teacher.get("/api/teacher/events").set(WEB), 200, "teacher events");
  assert.ok(teacherEvents.upcoming.some((e) => e.title === "Staff-only training"));
});

/* ------------------------------------ 13. permission isolation & accounts */

test("13. Users cannot access information outside their permissions", async () => {
  // Unauthenticated requests.
  expectStatus(await request(app).get("/api/admin/overview").set(WEB), 401, "anonymous admin access");
  expectStatus(await request(app).get("/api/teacher/classes").set(WEB), 401, "anonymous teacher access");
  expectStatus(await request(app).get("/api/parent/overview").set(WEB), 401, "anonymous parent access");
  expectStatus(await request(app).get("/api/auth/me").set(WEB), 401, "anonymous auth/me");

  // Parents cannot use admin or teacher routes, or touch another family's child.
  expectStatus(await parent.get("/api/admin/overview").set(WEB), 403, "parent on admin overview");
  expectStatus(await parent.get("/api/admin/students").set(WEB), 403, "parent listing students");
  expectStatus(await parent.post("/api/admin/students").set(WEB).send({ firstName: "Fake", lastName: "Student", gender: "MALE" }), 403, "parent registering a student");
  expectStatus(await parent.get("/api/teacher/classes").set(WEB), 403, "parent on teacher routes");
  for (const suffix of ["", "/attendance", "/results", "/fees", "/assignments"]) {
    expectStatus(await parent.get(`/api/parent/children/${S.student2.id}${suffix}`).set(WEB), 404, `parent reading another family's child${suffix || " profile"}`);
  }
  expectStatus(await parent.get(`/api/parent/children/${S.student3.id}/fees`).set(WEB), 404, "parent reading unrelated child's fees");
  expectStatus(await parent2.get(`/api/parent/children/${S.student1.id}/results`).set(WEB), 404, "second parent reading Ada's results");
  expectStatus(await parent2.get(`/api/parent/children/${S.student1.id}`).set(WEB), 404, "second parent reading Ada's profile");

  // Teachers cannot use admin or parent routes, or touch an unassigned class.
  expectStatus(await teacher.get("/api/admin/overview").set(WEB), 403, "teacher on admin overview");
  expectStatus(await teacher.get("/api/admin/students").set(WEB), 403, "teacher listing all students");
  expectStatus(await teacher.get("/api/admin/fees/invoices").set(WEB), 403, "teacher reading invoices");
  expectStatus(await teacher.get("/api/parent/overview").set(WEB), 403, "teacher on parent routes");
  expectBlocked(await teacher.get(`/api/teacher/attendance?classId=${S.classBId}`).set(WEB), "teacher attendance for unassigned class");
  expectBlocked(await teacher.get(`/api/teacher/results?classId=${S.classBId}&subjectId=${S.subjectId}&termId=${S.termId}`).set(WEB), "teacher results for unassigned class");
  expectBlocked(
    await teacher.post("/api/teacher/attendance").set(WEB).send({ classId: S.classBId, date: today, records: [{ studentId: S.student3.id, status: "PRESENT" }] }),
    "teacher recording attendance in unassigned class",
  );
  expectBlocked(await teacher.get(`/api/teacher/students/${S.student3.id}`).set(WEB), "teacher viewing student outside assigned classes");

  // Administrators use the admin portal, not the parent/teacher portals.
  expectStatus(await admin.get("/api/parent/overview").set(WEB), 403, "admin on parent routes");
  expectStatus(await admin.get("/api/teacher/classes").set(WEB), 403, "admin on teacher routes");
});

test("13b. Account deactivation revokes sessions and blocks sign-in until reactivated", async () => {
  expectStatus(await admin.patch(`/api/admin/teachers/${S.teacherId}/account`).set(WEB).send({ isActive: false }), 200, "deactivate teacher");
  expectStatus(await teacher.get("/api/teacher/classes").set(WEB), 401, "deactivated teacher's existing session");
  const blocked = await login(request.agent(app), "teacher@test.local", "Teacher#Test2026");
  expectStatus(blocked, 403, "deactivated teacher login");
  assert.equal(blocked.body.code, "ACCOUNT_DISABLED");

  expectStatus(await admin.patch(`/api/admin/teachers/${S.teacherId}/account`).set(WEB).send({ isActive: true }), 200, "reactivate teacher");
  const fresh = request.agent(app);
  expectStatus(await login(fresh, "teacher@test.local", "Teacher#Test2026"), 200, "reactivated teacher login");
  expectStatus(await fresh.get("/api/teacher/classes").set(WEB), 200, "reactivated teacher classes");
});

test("13c. Repeated failed sign-ins lock the account; password reset unlocks it and works end to end", async () => {
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    expectStatus(await login(parent3, "reset@test.local", `WrongPass#${attempt}`), 401, `failed login ${attempt}`);
  }
  const fifth = await login(parent3, "reset@test.local", "WrongPass#5");
  expectStatus(fifth, 423, "fifth failed login locks the account");
  assert.equal(fifth.body.code, "ACCOUNT_LOCKED");
  expectStatus(await login(parent3, "reset@test.local", S.parent3TempPassword), 423, "correct password rejected while locked");

  // Forgot-password for an unknown email gives the same generic answer and no link.
  const unknown = expectStatus(await request(app).post("/api/auth/forgot-password").set(WEB).send({ identifier: "nobody@test.local" }), 200, "forgot password for unknown email");
  assert.equal(unknown.resetUrl, undefined);

  const forgot = expectStatus(await request(app).post("/api/auth/forgot-password").set(WEB).send({ identifier: "reset@test.local", portal: "parent" }), 200, "forgot password");
  assert.ok(forgot.resetUrl, "development reset link is returned");
  const token = new URL(forgot.resetUrl).searchParams.get("token");
  assert.ok(token && token.length > 20);

  const weak = await request(app).post("/api/auth/reset-password").set(WEB).send({ token, password: "short" });
  expectStatus(weak, 422, "weak reset password rejected");
  const badToken = await request(app).post("/api/auth/reset-password").set(WEB).send({ token: "not-a-real-token-value", password: "Recovered#Test2026" });
  expectStatus(badToken, 400, "invalid reset token rejected");

  expectStatus(await request(app).post("/api/auth/reset-password").set(WEB).send({ token, password: "Recovered#Test2026" }), 200, "reset password");
  const reused = await request(app).post("/api/auth/reset-password").set(WEB).send({ token, password: "Another#Test2026" });
  expectStatus(reused, 400, "reset token cannot be reused");

  expectStatus(await login(parent3, "reset@test.local", S.parent3TempPassword), 401, "old password no longer works");
  const recovered = request.agent(app);
  const ok = expectStatus(await login(recovered, "reset@test.local", "Recovered#Test2026"), 200, "login with recovered password");
  assert.equal(ok.user.role, "PARENT");
});

/* ------------------------------------------ audit log & safe responses */

test("14. Administrative actions are written to the audit log without sensitive data", async () => {
  const logs = expectStatus(await admin.get("/api/admin/audit-logs?page=1&pageSize=100").set(WEB), 200, "audit log");
  const actions = new Set(logs.items.map((entry) => entry.action));
  for (const expected of ["LOGIN", "STUDENT_REGISTERED", "FEE_STRUCTURE_CREATED", "PAYMENT_RECORDED", "RESULTS_PUBLISHED", "ACCOUNT_DEACTIVATED"]) {
    assert.ok(actions.has(expected), `audit log contains ${expected}`);
  }
  const serialized = JSON.stringify(logs);
  assert.ok(!serialized.includes(S.teacherTempPassword), "audit log must not contain temporary passwords");
  assert.ok(!serialized.includes("passwordHash"));
});

/* -------------------------------------------------- CSV import process */

test("15. CSV imports validate every row, support dry runs and never silently discard bad rows", async () => {
  const types = expectStatus(await admin.get("/api/admin/import/types").set(WEB), 200, "import types");
  const keys = types.items.map((item) => item.type);
  for (const expected of ["students", "teachers", "parents", "classes", "attendance", "results", "payments"]) {
    assert.ok(keys.includes(expected), `import type ${expected} is supported`);
  }
  expectStatus(await parent.get("/api/admin/import/types").set(WEB), 403, "parent cannot use imports");

  const template = await admin.get("/api/admin/import/templates/students").set(WEB);
  assert.equal(template.status, 200);
  assert.match(template.headers["content-type"], /text\/csv/);
  assert.match(template.text.split("\n")[0], /admissionNumber,firstName,lastName/);

  const missing = await admin.post("/api/admin/import/students?dryRun=true").set(WEB).send({ csv: "firstName,lastName\nOnly,Two\n" });
  const missingBody = expectStatus(missing, 422, "CSV missing required columns");
  assert.equal(missingBody.code, "MISSING_COLUMNS");
  assert.ok(missingBody.report.errors.length > 0, "missing columns are reported, not ignored");

  const csv = [
    "admissionNumber,firstName,lastName,gender,className",
    "IMP-0001,Import,One,MALE,JSS 1A",
    "IMP-0002,Import,Two,UNKNOWN,JSS 1A",
    "IMP-0003,Import,Three,FEMALE,No Such Class",
  ].join("\n");

  const dry = await admin.post("/api/admin/import/students?dryRun=true").set(WEB).send({ csv, filename: "students.csv" });
  const dryBody = expectStatus(dry, 200, "dry-run import");
  assert.equal(dryBody.report.dryRun, true);
  assert.equal(dryBody.report.totalRows, 3);
  assert.equal(dryBody.report.created, 1);
  assert.equal(dryBody.report.invalid, 2);
  assert.equal(dryBody.report.errors.length, 2);
  assert.ok(dryBody.report.errors.every((e) => e.row >= 2 && typeof e.message === "string" && e.message.length > 0));

  // Dry run must not persist anything.
  assert.equal(expectStatus(await admin.get("/api/admin/students?search=Import").set(WEB), 200, "students after dry run").items.length, 0);

  const commit = await admin.post("/api/admin/import/students").set(WEB).send({ csv, filename: "students.csv" });
  const commitBody = expectStatus(commit, 201, "commit import");
  assert.equal(commitBody.report.dryRun, false);
  assert.equal(commitBody.report.created, 1);
  assert.equal(commitBody.report.invalid, 2);
  assert.equal(commitBody.report.errors.length, 2);
  const imported = expectStatus(await admin.get("/api/admin/students?search=Import").set(WEB), 200, "students after import");
  assert.equal(imported.items.length, 1);
  assert.equal(imported.items[0].admissionNumber, "IMP-0001");
  assert.equal(imported.items[0].name, "Import One");
  assert.equal(imported.items[0].className, "JSS 1A");

  // Importing the same file again reports every row (duplicate + invalid); nothing is skipped silently.
  const again = await admin.post("/api/admin/import/students").set(WEB).send({ csv, filename: "students.csv" });
  const againBody = expectStatus(again, 201, "duplicate import");
  assert.equal(againBody.report.created, 0);
  assert.equal(againBody.report.invalid, 3);
  assert.equal(againBody.report.errors.length, 3);

  // Teacher import creates accounts and returns temporary passwords once, never in history.
  const teacherCsv = "firstName,lastName,email,phone\nGrace,Importer,grace.importer@test.local,08030000009\n";
  const teacherImport = await admin.post("/api/admin/import/teachers").set(WEB).send({ csv: teacherCsv, filename: "teachers.csv" });
  const teacherBody = expectStatus(teacherImport, 201, "teacher import");
  assert.equal(teacherBody.report.created, 1);
  assert.equal(teacherBody.report.accounts.length, 1);
  const tempPassword = teacherBody.report.accounts[0].temporaryPassword;
  assert.ok(tempPassword && tempPassword.length >= 10);
  expectStatus(await login(request.agent(app), "grace.importer@test.local", tempPassword), 200, "imported teacher can sign in");

  const history = expectStatus(await admin.get("/api/admin/import/history").set(WEB), 200, "import history");
  assert.ok(history.items.length >= 3, "two student imports and one teacher import are recorded");
  assert.equal(history.items[0].type, "teachers");
  assert.equal(history.items[0].createdRows, 1);
  assert.equal(history.items[0].dryRun, false);
  assert.ok(!JSON.stringify(history).includes(tempPassword), "import history must not store temporary passwords");
});

/* ------------------------------------------------- sessions & logout */

test("16. Logout revokes the session, and changing a password signs out other devices", async () => {
  const temp = request.agent(app);
  expectStatus(await login(temp, ADMIN_EMAIL, ADMIN_PASSWORD), 200, "second admin session");
  expectStatus(await temp.get("/api/auth/me").set(WEB), 200, "second admin session works");
  expectStatus(await temp.post("/api/auth/logout").set(WEB), 200, "logout");
  expectStatus(await temp.get("/api/auth/me").set(WEB), 401, "session revoked after logout");

  const other = request.agent(app);
  expectStatus(await login(other, ADMIN_EMAIL, ADMIN_PASSWORD), 200, "third admin session");
  expectStatus(await admin.post("/api/auth/change-password").set(WEB).send({ currentPassword: ADMIN_PASSWORD, newPassword: "Admin#Test2027" }), 200, "admin changes password");
  expectStatus(await other.get("/api/auth/me").set(WEB), 401, "other session revoked after password change");
  expectStatus(await admin.get("/api/auth/me").set(WEB), 200, "current session stays signed in");
  expectStatus(await login(other, ADMIN_EMAIL, ADMIN_PASSWORD), 401, "old admin password rejected");
  expectStatus(await login(other, ADMIN_EMAIL, "Admin#Test2027"), 200, "new admin password works");
});
