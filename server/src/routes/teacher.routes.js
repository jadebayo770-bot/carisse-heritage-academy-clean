import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth, requirePermission, requireRole } from "../lib/auth.js";
import { ApiError, asyncHandler, conflict, forbidden, notFound, unprocessable } from "../lib/errors.js";
import { validate, idParam, dateOnlySchema, scoreSchema, optionalString, requiredString } from "../lib/validation.js";
import { formatDateOnly, monthRange, currentMonth, todayDateOnly, isTime, dayOfWeekMondayFirst } from "../lib/time.js";
import { attendanceStatsForStudents, fullName, initialsOf, announcementList, eventList, round1 } from "../services/summaries.js";
import { getActiveGradingSystem, getCurrentSession, getCurrentTerm, gradeResult } from "../lib/grading.js";
import { audit } from "../lib/audit.js";
import { paginationFrom } from "../lib/pagination.js";
import { notifyParentsOfClass, notifyRoles } from "../lib/notifications.js";
import { assignableClassSubjects, authorisedClass, authorisedSubject, currentRoster, teachingClasses, teacherOf } from "../services/teacher.js";

const router = Router();
router.use(requireAuth, requireRole("TEACHER"), requirePermission("portal.teacher"));

const classQuery = z.object({ classId: idParam, subjectId: idParam, termId: idParam });

router.get(
  "/overview",
  asyncHandler(async (req, res) => {
    const teacher = await teacherOf(req);
    const classes = await teachingClasses(teacher.id);
    const today = todayDateOnly();
    const day = dayOfWeekMondayFirst(today);
    const [timetable, assignments, announcements, classSubjects] = await Promise.all([
      prisma.timetableEntry.findMany({
        where: { teacherId: teacher.id },
        include: { class: true, subject: true },
        orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
      }),
      prisma.assignment.findMany({
        where: { teacherId: teacher.id },
        include: { class: true, subject: true, submissions: true },
        orderBy: { dueDate: "asc" },
      }),
      announcementList("TEACHERS", { limit: 3 }),
      assignableClassSubjects(teacher.id),
    ]);
    const todayEntries = timetable.filter((entry) => entry.dayOfWeek === day);
    const published = assignments.filter((assignment) => assignment.status === "PUBLISHED");
    const now = Date.now();
    const openAssignments = published.filter((assignment) => new Date(assignment.dueDate).getTime() >= now);
    const toGrade = published.reduce(
      (count, assignment) => count + assignment.submissions.filter((submission) => submission.status === "SUBMITTED").length,
      0,
    );
    const uniqueStudents = new Set();
    for (const item of classes) for (const studentId of item.studentIds) uniqueStudents.add(studentId);
    res.json({
      teacher: {
        id: teacher.id,
        name: fullName(teacher),
        staffNumber: teacher.staffNumber,
        qualification: teacher.qualification,
      },
      stats: {
        classes: classes.length,
        students: uniqueStudents.size,
        periodsToday: todayEntries.length,
        openAssignments: openAssignments.length,
        submissionsToGrade: toGrade,
      },
      today: {
        date: formatDateOnly(today),
        dayName: today.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" }),
        entries: todayEntries.map((entry) => ({
          id: entry.id,
          subject: entry.subject.name,
          className: entry.class.name,
          classId: entry.classId,
          room: entry.room,
          startTime: entry.startTime,
          endTime: entry.endTime,
        })),
      },
      classes: classes.map((item) => ({
        id: item.id,
        name: item.name,
        stage: item.stage,
        room: item.room,
        students: item.studentIds.length,
        isFormTeacher: item.isFormTeacher,
        subjects: item.mySubjects.map((subject) => subject.subjectName),
      })),
      teachingSubjects: classSubjects.map((entry) => ({
        id: entry.id,
        classId: entry.classId,
        className: entry.class.name,
        subjectId: entry.subjectId,
        subjectName: entry.subject.name,
        subjectCode: entry.subject.code,
      })),
      assignments: publicAssignments(assignments).filter((assignment) => assignment.status === "PUBLISHED").slice(0, 5),
      announcements,
    });
  }),
);

function publicAssignments(assignments) {
  return assignments.map((assignment) => {
    const total = assignment.submissions.length;
    const submitted = assignment.submissions.filter((entry) => entry.status !== "PENDING").length;
    const graded = assignment.submissions.filter((entry) => entry.status === "GRADED").length;
    return {
      id: assignment.id,
      title: assignment.title,
      description: assignment.description,
      classId: assignment.classId,
      className: assignment.class.name,
      subjectId: assignment.subjectId,
      subjectName: assignment.subject.name,
      dueDate: assignment.dueDate,
      dueDateOnly: formatDateOnly(assignment.dueDate),
      maxScore: assignment.maxScore,
      status: assignment.status,
      total,
      submitted,
      graded,
      createdAt: assignment.createdAt,
    };
  });
}

router.get(
  "/classes",
  asyncHandler(async (req, res) => {
    const teacher = await teacherOf(req);
    const classes = await teachingClasses(teacher.id);
    const terms = await prisma.term.findMany({ include: { session: true }, orderBy: [{ session: { startDate: "desc" } }, { sequence: "asc" }] });
    const currentTerm = await getCurrentTerm();
    res.json({
      currentTermId: currentTerm?.id ?? null,
      terms: terms.map((term) => ({ id: term.id, name: term.name, sessionName: term.session.name, isCurrent: term.isCurrent })),
      items: classes.map((item) => ({
        id: item.id,
        name: item.name,
        stage: item.stage,
        level: item.level,
        room: item.room,
        capacity: item.capacity,
        isFormTeacher: item.isFormTeacher,
        students: item.studentIds.length,
        subjects: item.classSubjects.map((entry) => ({
          id: entry.id,
          subjectId: entry.subjectId,
          subjectName: entry.subject.name,
          subjectCode: entry.subject.code,
          teacher: entry.teacher ? fullName(entry.teacher) : null,
          isMine: entry.teacherId === teacher.id,
        })),
        mySubjects: item.mySubjects,
      })),
      teachingSubjects: (await assignableClassSubjects(teacher.id)).map((entry) => ({
        id: entry.id,
        classId: entry.classId,
        className: entry.class.name,
        subjectId: entry.subjectId,
        subjectName: entry.subject.name,
        subjectCode: entry.subject.code,
      })),
    });
  }),
);

router.get(
  "/classes/:id/students",
  asyncHandler(async (req, res) => {
    const teacher = await teacherOf(req);
    const classId = validate(idParam, req.params.id);
    const classroom = await authorisedClass(teacher.id, classId);
    const roster = await currentRoster(classId);
    const stats = await attendanceStatsForStudents(roster.map((student) => student.id));
    const result = await Promise.all(
      roster.map(async (student) => {
        const marks = await prisma.result.findMany({
          where: { studentId: student.id, status: { in: ["SUBMITTED", "APPROVED", "PUBLISHED"] }, assessment: { classId } },
          select: { total: true },
        });
        const totals = marks.map((mark) => Number(mark.total ?? 0)).filter((value) => value > 0);
        return {
          id: student.id,
          firstName: student.firstName,
          lastName: student.lastName,
          name: fullName(student),
          initials: initialsOf(student),
          admissionNumber: student.admissionNumber,
          gender: student.gender,
          dateOfBirth: formatDateOnly(student.dateOfBirth),
          attendanceRate: stats.get(student.id)?.rate ?? null,
          attendance: stats.get(student.id) ?? null,
          average: totals.length ? round1(totals.reduce((sum, value) => sum + value, 0) / totals.length) : null,
        };
      }),
    );
    res.json({
      class: { id: classroom.id, name: classroom.name, stage: classroom.stage, room: classroom.room, classTeacher: classroom.classTeacher ? fullName(classroom.classTeacher) : null },
      items: result,
    });
  }),
);

router.get(
  "/students/:id",
  asyncHandler(async (req, res) => {
    const teacher = await teacherOf(req);
    const studentId = validate(idParam, req.params.id);
    const session = await getCurrentSession();
    const classes = await teachingClasses(teacher.id);
    const allowedIds = new Set(classes.map((item) => item.id));
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      include: {
        enrolments: { include: { class: { include: { classTeacher: true } }, session: true } },
        guardians: { include: { parent: true } },
      },
    });
    if (!student) throw notFound("Student not found.");
    const placement = student.enrolments.find((entry) => entry.status === "ACTIVE" && entry.sessionId === session?.id) ?? student.enrolments[0];
    if (!placement || !allowedIds.has(placement.classId)) throw notFound("Student not found.");
    const stats = await attendanceStatsForStudents([student.id]);
    res.json({
      student: {
        id: student.id,
        firstName: student.firstName,
        lastName: student.lastName,
        name: fullName(student),
        initials: initialsOf(student),
        admissionNumber: student.admissionNumber,
        gender: student.gender,
        dateOfBirth: formatDateOnly(student.dateOfBirth),
        status: student.status,
        className: placement.class.name,
        stage: placement.class.stage,
        classTeacher: placement.class.classTeacher ? fullName(placement.class.classTeacher) : null,
        sessionName: placement.session.name,
        attendance: stats.get(student.id) ?? null,
        guardians: student.guardians.map((link) => ({
          name: fullName(link.parent),
          relationship: link.relationship || "Guardian",
          phone: link.parent.phone,
          email: link.parent.email,
          isPrimary: link.isPrimary,
        })),
      },
    });
  }),
);

/* ------------------------------------------------------------ attendance */

const attendanceQuery = z.object({ classId: idParam, date: dateOnlySchema.optional() });

async function attendanceBoard(teacherId, classId, dateValue) {
  const classroom = await authorisedClass(teacherId, classId);
  const roster = await currentRoster(classId);
  const date = dateValue ? todayDateOnlyFromString(dateValue) : todayDateOnly();
  const records = await prisma.attendance.findMany({
    where: { classId, date, studentId: { in: roster.map((student) => student.id) } },
  });
  const byStudent = new Map(records.map((record) => [record.studentId, record]));
  return {
    class: { id: classroom.id, name: classroom.name, stage: classroom.stage, room: classroom.room },
    date: formatDateOnly(date),
    today: formatDateOnly(todayDateOnly()),
    alreadyRecorded: records.length > 0,
    students: roster.map((student) => ({
      id: student.id,
      name: fullName(student),
      initials: initialsOf(student),
      admissionNumber: student.admissionNumber,
      status: byStudent.get(student.id)?.status ?? null,
      note: byStudent.get(student.id)?.note ?? null,
    })),
  };
}

function todayDateOnlyFromString(value) {
  return new Date(`${value}T00:00:00.000Z`);
}

router.get(
  "/attendance",
  asyncHandler(async (req, res) => {
    const teacher = await teacherOf(req);
    const query = validate(attendanceQuery, req.query);
    res.json(await attendanceBoard(teacher.id, query.classId, query.date));
  }),
);

const attendanceSchema = z.object({
  classId: idParam,
  date: dateOnlySchema,
  records: z
    .array(
      z.object({
        studentId: idParam,
        status: z.enum(["PRESENT", "ABSENT", "LATE", "EXCUSED"]),
        note: optionalString(200),
      }),
    )
    .min(1, "Mark at least one student."),
});

router.post(
  "/attendance",
  asyncHandler(async (req, res) => {
    const teacher = await teacherOf(req);
    const body = validate(attendanceSchema, req.body);
    const date = todayDateOnlyFromString(body.date);
    const today = todayDateOnly();
    if (date.getTime() > today.getTime()) {
      throw unprocessable("Attendance cannot be recorded for a future date.", { date: "Choose today or an earlier date." });
    }
    await authorisedClass(teacher.id, body.classId);
    const roster = await currentRoster(body.classId);
    const rosterIds = new Set(roster.map((student) => student.id));
    for (const record of body.records) {
      if (!rosterIds.has(record.studentId)) {
        throw unprocessable("One or more students are not on the class roster.", { records: "Refresh the register and try again." });
      }
    }
    const existing = await prisma.attendance.count({
      where: { classId: body.classId, date, studentId: { in: [...rosterIds] } },
    });
    await prisma.$transaction(
      body.records.map((record) =>
        prisma.attendance.upsert({
          where: { studentId_date: { studentId: record.studentId, date } },
          create: {
            studentId: record.studentId,
            classId: body.classId,
            date,
            status: record.status,
            note: record.note ?? null,
            recordedById: req.user.id,
          },
          update: {
            classId: body.classId,
            status: record.status,
            note: record.note ?? null,
            recordedById: req.user.id,
          },
        }),
      ),
    );
    const counts = body.records.reduce(
      (acc, record) => {
        acc[record.status.toLowerCase()] = (acc[record.status.toLowerCase()] ?? 0) + 1;
        return acc;
      },
      { present: 0, absent: 0, late: 0, excused: 0 },
    );
    await audit(req, existing ? "ATTENDANCE_UPDATED" : "ATTENDANCE_RECORDED", {
      entityType: "Attendance",
      entityId: body.classId,
      summary: `Attendance ${existing ? "updated" : "recorded"} for class ${body.classId} on ${body.date} (${counts.present} present, ${counts.absent} absent, ${counts.late} late, ${counts.excused} excused)`,
      metadata: { classId: body.classId, date: body.date, counts },
    });
    res.status(existing ? 200 : 201).json({
      message: existing ? "Attendance register updated." : "Attendance register saved.",
      date: body.date,
      counts,
      updated: existing > 0,
    });
  }),
);

const reportQuery = z.object({ classId: idParam, month: z.string().optional() });

router.get(
  "/attendance/report",
  asyncHandler(async (req, res) => {
    const teacher = await teacherOf(req);
    const query = validate(reportQuery, req.query);
    const month = query.month || currentMonth();
    const range = monthRange(month);
    if (!range) throw unprocessable("Choose a valid month.", { month: "Use YYYY-MM." });
    const classroom = await authorisedClass(teacher.id, query.classId);
    const roster = await currentRoster(query.classId);
    const records = await prisma.attendance.findMany({
      where: { classId: query.classId, date: { gte: range.start, lt: range.end } },
      orderBy: { date: "asc" },
    });
    const byStudent = new Map(roster.map((student) => [student.id, { present: 0, absent: 0, late: 0, excused: 0, total: 0 }]));
    const byDate = new Map();
    for (const record of records) {
      const student = byStudent.get(record.studentId);
      if (student) {
        student[record.status.toLowerCase()] += 1;
        student.total += 1;
      }
      const key = formatDateOnly(record.date);
      const day = byDate.get(key) ?? { date: key, present: 0, absent: 0, late: 0, excused: 0, total: 0 };
      day[record.status.toLowerCase()] += 1;
      day.total += 1;
      byDate.set(key, day);
    }
    res.json({
      class: { id: classroom.id, name: classroom.name },
      month,
      students: roster.map((student) => {
        const stats = byStudent.get(student.id);
        return {
          id: student.id,
          name: fullName(student),
          admissionNumber: student.admissionNumber,
          ...stats,
          rate: stats.total ? Math.round(((stats.present + stats.late) / stats.total) * 1000) / 10 : null,
        };
      }),
      days: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)),
    });
  }),
);

/* ------------------------------------------------------------ results */

const resultsQuery = z.object({ classId: idParam, subjectId: idParam, termId: idParam });

async function gradingContext() {
  const grading = await getActiveGradingSystem();
  return {
    name: grading?.name ?? "Default grading",
    caMax: grading?.caMax ?? 30,
    examMax: grading?.examMax ?? 70,
    bands: grading?.bands?.length ? grading.bands.map((band) => ({ minScore: Number(band.minScore), maxScore: Number(band.maxScore), grade: band.grade, remark: band.remark })) : undefined,
  };
}

async function resultsBoard(teacherId, classId, subjectId, termId) {
  const classroom = await authorisedClass(teacherId, classId);
  if (classroom.classSubjects.find((entry) => entry.subjectId === subjectId)?.teacherId !== teacherId) {
    throw forbidden("You are not assigned to teach this subject in this class.");
  }
  const subject = await prisma.subject.findUnique({ where: { id: subjectId } });
  if (!subject) throw notFound("Subject not found.");
  const term = await prisma.term.findUnique({ where: { id: termId }, include: { session: true } });
  if (!term) throw notFound("Term not found.");
  const assessment = await prisma.assessment.findUnique({
    where: { classId_subjectId_termId: { classId, subjectId, termId } },
    include: { results: true },
  });
  const grading = await gradingContext();
  const caMax = assessment?.caMax ?? grading.caMax;
  const examMax = assessment?.examMax ?? grading.examMax;
  const roster = await currentRoster(classId);
  const byStudent = new Map((assessment?.results ?? []).map((result) => [result.studentId, result]));
  const students = roster.map((student) => {
    const result = byStudent.get(student.id) ?? null;
    return {
      id: student.id,
      name: fullName(student),
      initials: initialsOf(student),
      admissionNumber: student.admissionNumber,
      result: result
        ? {
            id: result.id,
            caScore: result.caScore == null ? null : Number(result.caScore),
            examScore: result.examScore == null ? null : Number(result.examScore),
            total: result.total == null ? null : Number(result.total),
            grade: result.grade,
            remark: result.remark,
            teacherRemark: result.teacherRemark,
            status: result.status,
            reviewNote: result.reviewNote,
            reviewedAt: result.reviewedAt,
          }
        : null,
    };
  });
  const statuses = [...new Set((assessment?.results ?? []).map((result) => result.status))];
  const totals = students.map((student) => student.result?.total).filter((value) => value != null);
  return {
    class: { id: classroom.id, name: classroom.name },
    subject: { id: subject.id, name: subject.name, code: subject.code },
    term: { id: term.id, name: term.name, sessionId: term.sessionId, sessionName: term.session.name },
    assessmentId: assessment?.id ?? null,
    caMax,
    examMax,
    grading,
    locked: statuses.some((status) => ["SUBMITTED", "APPROVED", "PUBLISHED"].includes(status)),
    statuses,
    students,
    summary: {
      entered: totals.length,
      total: students.length,
      average: totals.length ? round1(totals.reduce((sum, value) => sum + value, 0) / totals.length) : null,
    },
  };
}

router.get(
  "/results",
  asyncHandler(async (req, res) => {
    const teacher = await teacherOf(req);
    const query = validate(resultsQuery, req.query);
    const board = await resultsBoard(teacher.id, query.classId, query.subjectId, query.termId);
    const terms = await prisma.term.findMany({
      include: { session: true },
      orderBy: [{ session: { startDate: "desc" } }, { sequence: "asc" }],
    });
    res.json({
      ...board,
      terms: terms.map((term) => ({ id: term.id, name: term.name, sessionId: term.sessionId, sessionName: term.session.name, isCurrent: term.isCurrent })),
    });
  }),
);

const draftSchema = z.object({
  classId: idParam,
  subjectId: idParam,
  termId: idParam,
  rows: z
    .array(
      z.object({
        studentId: idParam,
        caScore: scoreSchema,
        examScore: scoreSchema,
        teacherRemark: optionalString(500),
      }),
    )
    .min(1, "Add at least one student row."),
});

router.post(
  "/results/draft",
  asyncHandler(async (req, res) => {
    const teacher = await teacherOf(req);
    const body = validate(draftSchema, req.body);
    const classroom = await authorisedClass(teacher.id, body.classId);
    if (classroom.classSubjects.find((entry) => entry.subjectId === body.subjectId)?.teacherId !== teacher.id) {
      throw forbidden("You are not assigned to teach this subject in this class.");
    }
    const subject = await prisma.subject.findUnique({ where: { id: body.subjectId } });
    const term = await prisma.term.findUnique({ where: { id: body.termId } });
    if (!subject || !term) throw notFound("Subject or term not found.");
    const grading = await gradingContext();
    const roster = await currentRoster(body.classId);
    const rosterIds = new Set(roster.map((student) => student.id));
    let assessment = await prisma.assessment.findUnique({
      where: { classId_subjectId_termId: { classId: body.classId, subjectId: body.subjectId, termId: body.termId } },
      include: { results: true },
    });
    if (assessment && assessment.results.some((result) => ["SUBMITTED", "APPROVED", "PUBLISHED"].includes(result.status))) {
      throw conflict("These results have been submitted for approval and can no longer be edited.");
    }
    if (!assessment) {
      assessment = await prisma.assessment.create({
        data: {
          title: `${subject.name} — ${term.name}`,
          classId: body.classId,
          subjectId: body.subjectId,
          termId: body.termId,
          caMax: grading.caMax,
          examMax: grading.examMax,
          createdById: req.user.id,
        },
        include: { results: true },
      });
    }
    const fields = {};
    for (const row of body.rows) {
      if (!rosterIds.has(row.studentId)) {
        fields.records = "One or more students are not on the class roster.";
      }
      if (row.caScore != null && (row.caScore < 0 || row.caScore > assessment.caMax)) {
        fields[`ca-${row.studentId}`] = `CA score must be between 0 and ${assessment.caMax}.`;
      }
      if (row.examScore != null && (row.examScore < 0 || row.examScore > assessment.examMax)) {
        fields[`exam-${row.studentId}`] = `Exam score must be between 0 and ${assessment.examMax}.`;
      }
      if (row.teacherRemark && row.teacherRemark.length > 500) {
        fields[`remark-${row.studentId}`] = "Remark must be 500 characters or fewer.";
      }
    }
    if (Object.keys(fields).length > 0) {
      throw unprocessable("Please correct the highlighted scores and try again.", fields);
    }
    const existingByStudent = new Map(assessment.results.map((result) => [result.studentId, result]));
    const operations = [];
    for (const row of body.rows) {
      const existing = existingByStudent.get(row.studentId);
      const blank = row.caScore == null && row.examScore == null && !row.teacherRemark;
      if (blank) {
        if (existing) operations.push(prisma.result.delete({ where: { id: existing.id } }));
        continue;
      }
      const graded = gradeResult({
        caScore: row.caScore,
        examScore: row.examScore,
        caMax: assessment.caMax,
        examMax: assessment.examMax,
        bands: grading.bands,
      });
      const data = {
        caScore: row.caScore,
        examScore: row.examScore,
        total: graded.total,
        grade: graded.grade,
        remark: graded.remark,
        teacherRemark: row.teacherRemark ?? null,
        status: "DRAFT",
        submittedAt: null,
        reviewedById: null,
        reviewedAt: null,
        reviewNote: null,
        publishedAt: null,
      };
      operations.push(
        prisma.result.upsert({
          where: { assessmentId_studentId: { assessmentId: assessment.id, studentId: row.studentId } },
          create: { assessmentId: assessment.id, studentId: row.studentId, ...data },
          update: data,
        }),
      );
    }
    await prisma.$transaction(operations);
    await audit(req, "RESULTS_SAVED_DRAFT", {
      entityType: "Assessment",
      entityId: assessment.id,
      summary: `Draft results saved for ${subject.name} · ${classroom.name} · ${term.name}`,
    });
    const board = await resultsBoard(teacher.id, body.classId, body.subjectId, body.termId);
    res.json({ message: "Draft results saved.", ...board });
  }),
);

const submitSchema = z.object({ classId: idParam, subjectId: idParam, termId: idParam });

router.post(
  "/results/submit",
  asyncHandler(async (req, res) => {
    const teacher = await teacherOf(req);
    const body = validate(submitSchema, req.body);
    const classroom = await authorisedClass(teacher.id, body.classId);
    if (classroom.classSubjects.find((entry) => entry.subjectId === body.subjectId)?.teacherId !== teacher.id) {
      throw forbidden("You are not assigned to teach this subject in this class.");
    }
    const assessment = await prisma.assessment.findUnique({
      where: { classId_subjectId_termId: { classId: body.classId, subjectId: body.subjectId, termId: body.termId } },
      include: { results: true, subject: true, term: true },
    });
    if (!assessment || assessment.results.length === 0) {
      throw unprocessable("Save draft results before submitting for approval.", { results: "No results have been entered yet." });
    }
    if (assessment.results.some((result) => ["APPROVED", "PUBLISHED"].includes(result.status))) {
      throw conflict("These results have already been approved or published.");
    }
    if (assessment.results.some((result) => result.status === "SUBMITTED")) {
      throw conflict("These results have already been submitted for approval.");
    }
    const roster = await currentRoster(body.classId);
    const byStudent = new Map(assessment.results.map((result) => [result.studentId, result]));
    const missing = roster.filter((student) => {
      const result = byStudent.get(student.id);
      return !result || result.caScore == null || result.examScore == null;
    });
    if (missing.length > 0) {
      throw unprocessable(
        `Enter both CA and exam scores for every student before submitting. Missing: ${missing.map((student) => fullName(student)).join(", ")}.`,
        { results: `Missing scores for ${missing.length} student${missing.length === 1 ? "" : "s"}.` },
      );
    }
    await prisma.result.updateMany({
      where: { assessmentId: assessment.id, status: { in: ["DRAFT", "RETURNED"] } },
      data: { status: "SUBMITTED", submittedAt: new Date(), reviewedById: null, reviewedAt: null, reviewNote: null },
    });
    await notifyRoles(["ADMIN"], {
      type: "RESULT",
      title: "Results awaiting approval",
      body: `${fullName(teacher)} submitted ${assessment.subject.name} results for ${classroom.name} (${assessment.term.name}).`,
      link: "/admin/dashboard",
    });
    await audit(req, "RESULTS_SUBMITTED", {
      entityType: "Assessment",
      entityId: assessment.id,
      summary: `Results submitted for approval: ${assessment.subject.name} · ${classroom.name} · ${assessment.term.name}`,
    });
    res.json({ message: "Results submitted for administrative approval.", ...(await resultsBoard(teacher.id, body.classId, body.subjectId, body.termId)) });
  }),
);

/* ------------------------------------------------------------ assignments */

const assignmentDate = z.string().min(4, "Enter a due date.");

function parseDueDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw unprocessable("Enter a valid due date.", { dueDate: "Enter a valid date and time." });
  return date;
}

router.get(
  "/assignments",
  asyncHandler(async (req, res) => {
    const teacher = await teacherOf(req);
    const assignments = await prisma.assignment.findMany({
      where: { teacherId: teacher.id },
      include: { class: true, subject: true, term: true, submissions: true },
      orderBy: { dueDate: "desc" },
    });
    res.json({
      items: publicAssignments(assignments).map((assignment, index) => ({ ...assignment, termName: assignments[index].term?.name ?? null })),
      teachingSubjects: (await assignableClassSubjects(teacher.id)).map((entry) => ({
        id: entry.id,
        classId: entry.classId,
        className: entry.class.name,
        subjectId: entry.subjectId,
        subjectName: entry.subject.name,
      })),
    });
  }),
);

const assignmentSchema = z.object({
  title: requiredString("Title", 3, 160),
  description: optionalString(2000),
  classId: idParam,
  subjectId: idParam,
  dueDate: assignmentDate,
  maxScore: z.coerce.number().int().min(1, "Max score must be at least 1.").max(1000).default(100),
});

router.post(
  "/assignments",
  asyncHandler(async (req, res) => {
    const teacher = await teacherOf(req);
    const body = validate(assignmentSchema, req.body);
    const classroom = await authorisedClass(teacher.id, body.classId);
    if (classroom.classSubjects.find((entry) => entry.subjectId === body.subjectId)?.teacherId !== teacher.id) {
      throw forbidden("You are not assigned to teach this subject in this class.");
    }
    const dueDate = parseDueDate(body.dueDate);
    const term = await getCurrentTerm();
    const roster = await currentRoster(body.classId);
    const created = await prisma.$transaction(async (tx) => {
      const assignment = await tx.assignment.create({
        data: {
          title: body.title,
          description: body.description,
          classId: body.classId,
          subjectId: body.subjectId,
          teacherId: teacher.id,
          termId: term?.id ?? null,
          dueDate,
          maxScore: body.maxScore,
          status: "PUBLISHED",
          submissions: {
            create: roster.map((student) => ({ studentId: student.id, status: "PENDING" })),
          },
        },
        include: { class: true, subject: true, submissions: true },
      });
      return assignment;
    });
    await notifyParentsOfClass(body.classId, {
      type: "ASSIGNMENT",
      title: "New assignment",
      body: `${body.title} (${created.subject.name}) is due ${dueDate.toLocaleDateString("en-GB")}.`,
      link: "/portal/dashboard",
    });
    await audit(req, "ASSIGNMENT_CREATED", {
      entityType: "Assignment",
      entityId: created.id,
      summary: `Assignment created: ${created.title} for ${created.class.name}`,
    });
    res.status(201).json({
      message: "Assignment published to the class.",
      item: publicAssignments([created])[0],
    });
  }),
);

const assignmentUpdateSchema = z.object({
  title: requiredString("Title", 3, 160).optional(),
  description: optionalString(2000).optional(),
  dueDate: assignmentDate.optional(),
  maxScore: z.coerce.number().int().min(1).max(1000).optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "CLOSED"]).optional(),
});

async function ownAssignment(teacherId, assignmentId) {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: { class: true, subject: true, submissions: true },
  });
  if (!assignment || assignment.teacherId !== teacherId) throw notFound("Assignment not found.");
  return assignment;
}

router.patch(
  "/assignments/:id",
  asyncHandler(async (req, res) => {
    const teacher = await teacherOf(req);
    const id = validate(idParam, req.params.id);
    const body = validate(assignmentUpdateSchema, req.body);
    const existing = await ownAssignment(teacher.id, id);
    const updated = await prisma.assignment.update({
      where: { id },
      data: {
        title: body.title ?? undefined,
        description: body.description === undefined ? undefined : body.description,
        dueDate: body.dueDate ? parseDueDate(body.dueDate) : undefined,
        maxScore: body.maxScore ?? undefined,
        status: body.status ?? undefined,
      },
      include: { class: true, subject: true, submissions: true },
    });
    await audit(req, "ASSIGNMENT_UPDATED", {
      entityType: "Assignment",
      entityId: id,
      summary: `Assignment updated: ${updated.title} for ${updated.class.name}`,
      metadata: { before: { title: existing.title, dueDate: existing.dueDate, status: existing.status }, after: { title: updated.title, dueDate: updated.dueDate, status: updated.status } },
    });
    res.json({ message: "Assignment updated.", item: publicAssignments([updated])[0] });
  }),
);

router.delete(
  "/assignments/:id",
  asyncHandler(async (req, res) => {
    const teacher = await teacherOf(req);
    const id = validate(idParam, req.params.id);
    const existing = await ownAssignment(teacher.id, id);
    await prisma.assignment.delete({ where: { id } });
    await audit(req, "ASSIGNMENT_DELETED", {
      entityType: "Assignment",
      entityId: id,
      summary: `Assignment deleted: ${existing.title} for ${existing.class.name}`,
    });
    res.json({ message: "Assignment deleted.", ok: true });
  }),
);

router.get(
  "/assignments/:id/submissions",
  asyncHandler(async (req, res) => {
    const teacher = await teacherOf(req);
    const id = validate(idParam, req.params.id);
    const existing = await ownAssignment(teacher.id, id);
    const submissions = await prisma.assignmentSubmission.findMany({
      where: { assignmentId: id },
      include: { student: true },
      orderBy: { student: { lastName: "asc" } },
    });
    res.json({
      assignment: publicAssignments([existing])[0],
      items: submissions.map((submission) => ({
        id: submission.id,
        studentId: submission.studentId,
        studentName: fullName(submission.student),
        admissionNumber: submission.student.admissionNumber,
        status: submission.status,
        submittedAt: submission.submittedAt,
        score: submission.score == null ? null : Number(submission.score),
        feedback: submission.feedback,
      })),
    });
  }),
);

const submissionSchema = z.object({
  status: z.enum(["PENDING", "SUBMITTED", "LATE", "GRADED"]),
  score: scoreSchema,
  feedback: optionalString(1000),
});

router.patch(
  "/submissions/:id",
  asyncHandler(async (req, res) => {
    const teacher = await teacherOf(req);
    const id = validate(idParam, req.params.id);
    const body = validate(submissionSchema, req.body);
    const submission = await prisma.assignmentSubmission.findUnique({
      where: { id },
      include: { assignment: { include: { class: true } }, student: true },
    });
    if (!submission || submission.assignment.teacherId !== teacher.id) throw notFound("Submission not found.");
    if (body.status === "GRADED") {
      if (body.score == null) throw unprocessable("Enter a score before marking the work as graded.", { score: "Enter a score." });
      if (body.score < 0 || body.score > submission.assignment.maxScore) {
        throw unprocessable(`Score must be between 0 and ${submission.assignment.maxScore}.`, { score: `Score must be between 0 and ${submission.assignment.maxScore}.` });
      }
    }
    const data = {
      status: body.status,
      score: body.status === "GRADED" || body.status === "SUBMITTED" || body.status === "LATE" ? body.score ?? null : null,
      feedback: body.feedback ?? null,
    };
    if (body.status === "PENDING") {
      data.submittedAt = null;
      data.score = null;
    } else if (body.status === "SUBMITTED" || body.status === "LATE") {
      data.submittedAt = submission.submittedAt ?? new Date();
    }
    const updated = await prisma.assignmentSubmission.update({ where: { id }, data });
    await audit(req, "SUBMISSION_UPDATED", {
      entityType: "AssignmentSubmission",
      entityId: id,
      summary: `Submission for ${submission.student.firstName} ${submission.student.lastName} marked ${body.status} (${submission.assignment.title})`,
    });
    res.json({
      message: "Submission updated.",
      item: {
        id: updated.id,
        studentId: updated.studentId,
        status: updated.status,
        submittedAt: updated.submittedAt,
        score: updated.score == null ? null : Number(updated.score),
        feedback: updated.feedback,
      },
    });
  }),
);

/* ------------------------------------------------------------ timetable & communication */

router.get(
  "/timetable",
  asyncHandler(async (req, res) => {
    const teacher = await teacherOf(req);
    const entries = await prisma.timetableEntry.findMany({
      where: { teacherId: teacher.id },
      include: { class: true, subject: true },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
    });
    res.json({
      items: entries.map((entry) => ({
        id: entry.id,
        classId: entry.classId,
        className: entry.class.name,
        subjectId: entry.subjectId,
        subjectName: entry.subject.name,
        dayOfWeek: entry.dayOfWeek,
        startTime: entry.startTime,
        endTime: entry.endTime,
        room: entry.room,
      })),
    });
  }),
);

router.get(
  "/announcements",
  asyncHandler(async (req, res) => {
    const { page, pageSize, skip, take } = paginationFrom(req.query, 10);
    const all = await announcementList("TEACHERS");
    res.json({
      items: all.slice(skip, skip + take),
      pagination: { page, pageSize, total: all.length, totalPages: Math.max(1, Math.ceil(all.length / pageSize)) },
    });
  }),
);

router.get(
  "/events",
  asyncHandler(async (req, res) => {
    const items = await eventList("TEACHERS");
    res.json({ items, upcoming: items.filter((item) => item.upcoming) });
  }),
);

export default router;
