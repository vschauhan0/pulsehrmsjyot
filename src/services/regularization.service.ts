import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { MAX_SESSION_MS, LONG_SESSION_MS, config } from "@/lib/config";
import { errors } from "@/lib/errors";
import { overlapsAny } from "@/lib/attendance-calc";
import { businessDateOf, dateToDb, dbToDate, formatDateTime, zonedInputToUtc } from "@/lib/time";
import type { Actor, RequestMeta } from "@/types";
import { writeAudit } from "./audit.service";
import { assertCanAccessEmployee } from "./attendance.service";
import { assertPeriodOpen, lockEmployee, TX_OPTIONS } from "./period-guard";

export interface RegularizeInput {
  sessionId: string;
  correctedPunchIn: string; // business-timezone wall clock "YYYY-MM-DDTHH:mm"
  correctedPunchOut: string;
  reason: string;
  remark: string;
}

/**
 * Regularize (correct) one attendance session.
 *
 * Eligible sessions: INCOMPLETE, OPEN sessions that exceeded the maximum length
 * (missed punch-out), and COMPLETED sessions flagged for review. Normal completed
 * sessions and already-regularized sessions are rejected, as are sessions still
 * in progress.
 *
 * The original values are preserved in attendance_regularizations and the audit log;
 * nothing is overwritten silently.
 */
export async function regularizeSession(actor: Actor, input: RegularizeInput, meta: RequestMeta = {}, now: Date = new Date()) {
  if (actor.role !== "MANAGER" && actor.role !== "HR_ADMIN") throw errors.forbidden();

  let correctedIn: Date;
  let correctedOut: Date;
  try {
    correctedIn = zonedInputToUtc(input.correctedPunchIn);
    correctedOut = zonedInputToUtc(input.correctedPunchOut);
  } catch {
    throw errors.badRequest("Invalid corrected timestamps");
  }

  return prisma.$transaction(async (tx) => {
    const session = await tx.attendanceSession.findUnique({ where: { id: input.sessionId } });
    if (!session) throw errors.notFound("Attendance session not found");

    // Department-level authorization (HR: any; manager: own department's employees only).
    const employee = await assertCanAccessEmployee(actor, session.employeeId, tx);
    if (employee.id === actor.id) throw errors.forbidden("You cannot regularize your own attendance");

    await lockEmployee(tx, session.employeeId);
    const date = dbToDate(session.attendanceDate);
    // Payroll lock check (blocks if locked; waits if a lock is in progress).
    await assertPeriodOpen(tx, date);

    // Re-read under the employee lock to avoid racing with a punch OUT.
    const current = await tx.attendanceSession.findUniqueOrThrow({ where: { id: session.id } });
    const stale = current.status === "OPEN" && now.getTime() - current.punchIn.getTime() > MAX_SESSION_MS;
    if (current.status === "REGULARIZED") throw errors.unprocessable("This session has already been regularized.");
    if (current.status === "COMPLETED" && !current.reviewFlag) {
      throw errors.unprocessable("This session is already complete and does not need regularization.");
    }
    if (current.status === "OPEN" && !stale) {
      throw errors.unprocessable("This session is still in progress. It can be regularized once it is overdue.");
    }

    // ---- Timestamp validation ----
    if (correctedOut <= correctedIn) throw errors.unprocessable("Corrected OUT must be after corrected IN.");
    if (correctedOut > now) throw errors.unprocessable("Corrected OUT cannot be in the future.");
    if (businessDateOf(correctedIn) !== date) {
      throw errors.unprocessable(`Corrected IN must be on the attendance date (${date}).`);
    }
    if (correctedOut.getTime() - correctedIn.getTime() > MAX_SESSION_MS) {
      throw errors.unprocessable(`A session cannot be longer than ${config.maxSessionHours} hours.`);
    }
    const others = await tx.attendanceSession.findMany({
      where: {
        employeeId: current.employeeId,
        id: { not: current.id },
        punchIn: { gte: new Date(correctedIn.getTime() - MAX_SESSION_MS), lte: correctedOut },
      },
      select: { punchIn: true, punchOut: true },
    });
    if (overlapsAny(correctedIn, correctedOut, others.map((o) => ({ start: o.punchIn, end: o.punchOut })))) {
      throw errors.unprocessable("The corrected times overlap another session of this employee.");
    }

    const regularization = await tx.attendanceRegularization.create({
      data: {
        attendanceSessionId: current.id,
        employeeId: current.employeeId,
        managerId: actor.id,
        attendanceDate: current.attendanceDate,
        originalPunchIn: current.punchIn,
        originalPunchOut: current.punchOut,
        originalStatus: current.status,
        correctedPunchIn: correctedIn,
        correctedPunchOut: correctedOut,
        reason: input.reason,
        remark: input.remark,
      },
    });
    const updated = await tx.attendanceSession.update({
      where: { id: current.id },
      data: {
        punchIn: correctedIn,
        punchOut: correctedOut,
        status: "REGULARIZED",
        reviewFlag: null,
      },
    });
    await writeAudit(
      {
        actorId: actor.id,
        action: "ATTENDANCE_REGULARIZED",
        entityType: "AttendanceSession",
        entityId: current.id,
        oldValue: {
          employeeCode: employee.employeeCode,
          attendanceDate: date,
          punchIn: current.punchIn.toISOString(),
          punchOut: current.punchOut?.toISOString() ?? null,
          status: current.status,
          reviewFlag: current.reviewFlag,
        },
        newValue: {
          regularizationId: regularization.id,
          punchIn: correctedIn.toISOString(),
          punchOut: correctedOut.toISOString(),
          status: "REGULARIZED",
          reason: input.reason,
          remark: input.remark,
          longSession: correctedOut.getTime() - correctedIn.getTime() > LONG_SESSION_MS,
        },
        meta,
      },
      tx,
    );
    return {
      regularization,
      session: updated,
      message: `Attendance for ${employee.name} on ${date} regularized (${formatDateTime(correctedIn)} – ${formatDateTime(correctedOut)}).`,
    };
  }, TX_OPTIONS);
}

export interface RegularizationFilter {
  from?: string;
  to?: string;
  employeeId?: string;
  q?: string;
  page: number;
  pageSize: number;
}

export async function listRegularizations(actor: Actor, f: RegularizationFilter) {
  const scope: Prisma.AttendanceRegularizationWhereInput =
    actor.role === "HR_ADMIN"
      ? {}
      : actor.role === "MANAGER"
        ? { employee: { departmentId: actor.departmentId ?? "00000000-0000-0000-0000-000000000000" } }
        : { employeeId: actor.id };
  const where: Prisma.AttendanceRegularizationWhereInput = {
    AND: [
      scope,
      f.employeeId ? { employeeId: f.employeeId } : {},
      f.from || f.to
        ? { attendanceDate: { ...(f.from ? { gte: dateToDb(f.from) } : {}), ...(f.to ? { lte: dateToDb(f.to) } : {}) } }
        : {},
      f.q
        ? { OR: [
            { employee: { name: { contains: f.q, mode: "insensitive" } } },
            { employee: { employeeCode: { contains: f.q, mode: "insensitive" } } },
            { reason: { contains: f.q, mode: "insensitive" } },
          ] }
        : {},
    ],
  };
  const [total, rows] = await Promise.all([
    prisma.attendanceRegularization.count({ where }),
    prisma.attendanceRegularization.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (f.page - 1) * f.pageSize,
      take: f.pageSize,
      include: {
        employee: { select: { id: true, name: true, employeeCode: true, department: { select: { name: true } } } },
        manager: { select: { id: true, name: true, employeeCode: true, role: true } },
      },
    }),
  ]);
  return {
    total,
    page: f.page,
    pageSize: f.pageSize,
    rows: rows.map((r) => ({ ...r, attendanceDate: dbToDate(r.attendanceDate) })),
  };
}
