import { prisma } from "@/lib/prisma";
import { config } from "@/lib/config";
import { AppError, errors } from "@/lib/errors";
import { DUMMY_HASH, hashPassword, verifyPassword } from "@/lib/auth/password";
import type { Actor, RequestMeta } from "@/types";
import { writeAudit } from "./audit.service";

/**
 * Verify credentials. Accepts an email address or an employee ID.
 * Failed attempts are recorded in the audit log, which also provides a
 * database-backed rate limit that works across serverless instances.
 */
export async function authenticate(identifier: string, password: string, meta: RequestMeta = {}) {
  const ident = identifier.trim();
  const key = ident.toLowerCase();

  const since = new Date(Date.now() - config.loginWindowMinutes * 60_000);
  const recentFailures = await prisma.auditLog.count({
    where: { action: "LOGIN_FAILED", entityType: "Auth", entityId: key.slice(0, 64), createdAt: { gte: since } },
  });
  if (recentFailures >= config.loginMaxAttempts) {
    throw new AppError("RATE_LIMITED", `Too many failed attempts. Try again in ${config.loginWindowMinutes} minutes.`);
  }

  const user = await prisma.user.findFirst({
    where: ident.includes("@") ? { email: key } : { employeeCode: ident.toUpperCase() },
  });
  const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !valid) {
    await writeAudit({ actorId: user?.id ?? null, action: "LOGIN_FAILED", entityType: "Auth", entityId: key.slice(0, 64), meta });
    throw new AppError("UNAUTHORIZED", "Invalid email / employee ID or password.");
  }
  if (user.status !== "ACTIVE") {
    await writeAudit({ actorId: user.id, action: "LOGIN_BLOCKED_INACTIVE", entityType: "Auth", entityId: key.slice(0, 64), meta });
    throw errors.forbidden("Your account has been deactivated. Contact HR.");
  }
  await writeAudit({ actorId: user.id, action: "LOGIN", entityType: "User", entityId: user.id, meta });
  return user;
}

export async function changePassword(actor: Actor, currentPassword: string, newPassword: string, meta: RequestMeta = {}) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: actor.id } });
  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    throw errors.unprocessable("Current password is incorrect.");
  }
  if (currentPassword === newPassword) throw errors.unprocessable("New password must be different from the current one.");
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: actor.id }, data: { passwordHash: await hashPassword(newPassword) } });
    await writeAudit({ actorId: actor.id, action: "PASSWORD_CHANGED", entityType: "User", entityId: actor.id, meta }, tx);
  });
}
