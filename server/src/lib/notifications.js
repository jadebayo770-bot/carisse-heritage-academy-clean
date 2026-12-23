import { prisma } from "../db.js";

export async function notifyUsers(userIds, { type = "GENERAL", title, body = null, link = null }) {
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return;
  await prisma.notification.createMany({
    data: unique.map((userId) => ({ userId, type, title, body, link })),
  });
}

export async function notifyRoles(roleNames, payload) {
  const users = await prisma.user.findMany({
    where: { isActive: true, role: { name: { in: roleNames } } },
    select: { id: true },
  });
  await notifyUsers(users.map((user) => user.id), payload);
}

/** Notifies every active parent linked to any student in the given class. */
export async function notifyParentsOfClass(classId, payload) {
  const links = await prisma.parentStudent.findMany({
    where: {
      student: {
        enrolments: { some: { classId, status: "ACTIVE" } },
        status: "ACTIVE",
      },
      parent: { user: { isActive: true } },
    },
    select: { parent: { select: { userId: true } } },
  });
  await notifyUsers(
    links.map((link) => link.parent.userId),
    payload,
  );
}

export async function notifyParentsOfStudent(studentId, payload) {
  const links = await prisma.parentStudent.findMany({
    where: { studentId, parent: { user: { isActive: true } } },
    select: { parent: { select: { userId: true } } },
  });
  await notifyUsers(
    links.map((link) => link.parent.userId),
    payload,
  );
}
