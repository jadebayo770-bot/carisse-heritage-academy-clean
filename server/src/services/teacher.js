import { prisma } from "../db.js";
import { forbidden, notFound } from "../lib/errors.js";
import { getCurrentSession } from "../lib/grading.js";

export async function teacherOf(req) {
  if (!req.user.teacher) throw forbidden("No teacher profile is linked to this account.");
  return req.user.teacher;
}

/** Classes the teacher may access: form classes and classes where they teach a subject. */
export async function teachingClasses(teacherId) {
  const session = await getCurrentSession();
  const classes = await prisma.schoolClass.findMany({
    where: {
      isActive: true,
      OR: [{ classTeacherId: teacherId }, { classSubjects: { some: { teacherId } } }],
    },
    include: {
      classTeacher: true,
      classSubjects: { include: { subject: true, teacher: true }, orderBy: { subject: { name: "asc" } } },
    },
    orderBy: { name: "asc" },
  });
  const ids = classes.map((item) => item.id);
  const enrolments =
    session && ids.length
      ? await prisma.enrollment.findMany({
          where: { sessionId: session.id, status: "ACTIVE", classId: { in: ids } },
          select: { classId: true, studentId: true },
        })
      : [];
  return classes.map((item) => ({
    ...item,
    isFormTeacher: item.classTeacherId === teacherId,
    studentIds: enrolments.filter((entry) => entry.classId === item.id).map((entry) => entry.studentId),
    mySubjects: item.classSubjects
      .filter((entry) => entry.teacherId === teacherId)
      .map((entry) => ({ id: entry.id, subjectId: entry.subjectId, subjectName: entry.subject.name, subjectCode: entry.subject.code })),
  }));
}

export async function authorisedClass(teacherId, classId) {
  const classroom = await prisma.schoolClass.findFirst({
    where: {
      id: classId,
      OR: [{ classTeacherId: teacherId }, { classSubjects: { some: { teacherId } } }],
    },
    include: { classTeacher: true, classSubjects: { include: { subject: true, teacher: true } } },
  });
  if (!classroom) throw notFound("Class not found or not assigned to you.");
  return classroom;
}

export async function authorisedSubject(teacherId, classId, subjectId) {
  const link = await prisma.classSubject.findUnique({
    where: { classId_subjectId: { classId, subjectId } },
    include: { class: true, subject: true },
  });
  if (!link || link.teacherId !== teacherId) {
    throw forbidden("You are not assigned to teach this subject in this class.");
  }
  return link;
}

/** The teacher's own class/subject teaching assignments. */
export async function assignableClassSubjects(teacherId) {
  return prisma.classSubject.findMany({
    where: { teacherId, class: { isActive: true } },
    include: { class: true, subject: true },
    orderBy: [{ class: { name: "asc" } }, { subject: { name: "asc" } }],
  });
}

/** Active students enrolled in a class for the current academic session. */
export async function currentRoster(classId) {
  const session = await getCurrentSession();
  if (!session) return [];
  const enrolments = await prisma.enrollment.findMany({
    where: { classId, sessionId: session.id, status: "ACTIVE", student: { status: "ACTIVE" } },
    include: { student: true },
    orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }],
  });
  return enrolments.map((entry) => entry.student);
}
