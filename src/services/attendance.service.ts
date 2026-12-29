import type { AttendanceSession, Prisma } from "@prisma/client";
import { prisma, type Tx } from "@/lib/prisma";
import { LONG_SESSION_MS, MAX_SESSION_MS, config } from "@/lib/config";
import { errors } from "@/lib/errors";
import {
  businessDateOf,
  dateToDb,
  dbToDate,
  formatTime,
  monthBounds,
  todayStr,
} from "@/lib/time";
import {
  summarizeDay,
  summarizeDays,
  summarizeMonth,
  type DayStatus,
  type DaySummary,
  type MonthSummary,
} from "@/lib/attendance-calc";
import type { Actor, RequestMeta } from "@/types";
import { writeAudit } from "./audit.service";
import { assertPeriodOpen, isPeriodLocked, lockEmployee, TX_OPTIONS } from "./period-guard";

// ---------------------------------------------------------------------------
// Scoping helpers
// ---------------------------------------------------------------------------

/** Which employees' attendance can this actor see? */
export function attendanceScope(actor: Actor): Prisma.UserWhereInput {
  switch (actor.role) {
    case "HR_ADMIN":
      return { role: "EMPLOYEE" };
    case "MANAGER":
      // A manager without a department sees nobody.
      return { role: "EMPLOYEE", departmentId: actor.departmentId ?? "00000000-0000-0000-0000-000000000000" };
    default:
      return { id: actor.id };
  }
}

export async function assertCanAccessEmployee(actor: Actor, employeeId: string, tx: Tx = prisma) {
  const emp = await tx.user.findUnique({
    where: { id: employeeId },
    select: { id: true, name: true, employeeCode: true, role: true, departmentId: true, status: true, department: { select: { name: true } } },
  });
  if (!emp) throw errors.notFound("Employee not found");
  if (actor.role === "HR_ADMIN") return emp;
  if (actor.role === "MANAGER") {
    if (!actor.departmentId || emp.departmentId !== actor.departmentId || emp.role !== "EMPLOYEE") {
      throw errors.forbidden("You can only access employees in your own department");
    }
    return emp;
  }
  if (emp.id !== actor.id) throw errors.forbidden("You can only access your own attendance");
  return emp;
}

const toCalc = (s: AttendanceSession) => ({
  id: s.id,
  punchIn: s.punchIn,
  punchOut: s.punchOut,
  status: s.status,
  reviewFlag: s.reviewFlag,
  attendanceDate: dbToDate(s.attendanceDate),
});

// ---------------------------------------------------------------------------
// Punching
// ---------------------------------------------------------------------------

async function loadActiveEmployee(tx: Tx, userId: string) {
  const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true, role: true, status: true } });
  if (!user || user.status !== "ACTIVE") throw errors.forbidden("Your account is not active");
  if (user.role !== "EMPLOYEE") throw errors.forbidden("Only employees record attendance");
  return user;
}

export interface PunchResult {
  session: AttendanceSession;
  message: string;
  warning?: string;
}

export async function punchIn(actor: Actor, meta: RequestMeta = {}, now: Date = new Date()): Promise<PunchResult> {
  const date = businessDateOf(now);
  return prisma.$transaction(async (tx) => {
    await loadActiveEmployee(tx, actor.id);
    await lockEmployee(tx, actor.id);

    let warning: string | undefined;
    const open = await tx.attendanceSession.findFirst({ where: { employeeId: actor.id, status: "OPEN" } });
    if (open) {
      if (now.getTime() - open.punchIn.getTime() <= MAX_SESSION_MS) {
        throw errors.conflict(`You are already punched in since ${formatTime(open.punchIn)}.`);
      }
      // Stale session: the employee forgot to punch out. Flag it for manager review.
      await assertPeriodOpen(tx, dbToDate(open.attendanceDate));
      await tx.attendanceSession.update({
        where: { id: open.id },
        data: { status: "INCOMPLETE", reviewFlag: "MISSING_OUT" },
      });
      await writeAudit(
        { actorId: actor.id, action: "ATTENDANCE_AUTO_FLAGGED", entityType: "AttendanceSession", entityId: open.id,
          oldValue: { status: "OPEN" }, newValue: { status: "INCOMPLETE", reviewFlag: "MISSING_OUT" }, meta },
        tx,
      );
      warning = `Your previous session from ${formatTime(open.punchIn)} (${dbToDate(open.attendanceDate)}) had no punch OUT and was flagged for manager review.`;
    }

    await assertPeriodOpen(tx, date);
    const session = await tx.attendanceSession.create({
      data: { employeeId: actor.id, attendanceDate: dateToDb(date), punchIn: now, status: "OPEN" },
    });
    await writeAudit(
      { actorId: actor.id, action: "PUNCH_IN", entityType: "AttendanceSession", entityId: session.id,
        newValue: { attendanceDate: date, punchIn: now.toISOString() }, meta },
      tx,
    );
    return { session, message: `Punched IN at ${formatTime(now)}`, warning };
  }, TX_OPTIONS);
}

export async function punchOut(actor: Actor, meta: RequestMeta = {}, now: Date = new Date()): Promise<PunchResult> {
  const result = await prisma.$transaction(async (tx) => {
    await loadActiveEmployee(tx, actor.id);
    await lockEmployee(tx, actor.id);

    const open = await tx.attendanceSession.findFirst({ where: { employeeId: actor.id, status: "OPEN" } });
    if (!open) throw errors.conflict("You are not punched in. Punch IN before punching OUT.");

    await assertPeriodOpen(tx, dbToDate(open.attendanceDate));
    const durationMs = now.getTime() - open.punchIn.getTime();
    if (durationMs <= 0) throw errors.unprocessable("Punch OUT must be after punch IN.");

    if (durationMs > MAX_SESSION_MS) {
      const flagged = await tx.attendanceSession.update({
        where: { id: open.id },
        data: { status: "INCOMPLETE", reviewFlag: "MISSING_OUT" },
      });
      await writeAudit(
        { actorId: actor.id, action: "ATTENDANCE_AUTO_FLAGGED", entityType: "AttendanceSession", entityId: open.id,
          oldValue: { status: "OPEN" }, newValue: { status: "INCOMPLETE", reviewFlag: "MISSING_OUT" }, meta },
        tx,
      );
      return { flagged };
    }

    const session = await tx.attendanceSession.update({
      where: { id: open.id },
      data: {
        punchOut: now,
        status: "COMPLETED",
        reviewFlag: durationMs > LONG_SESSION_MS ? "LONG_SESSION" : null,
      },
    });
    await writeAudit(
      { actorId: actor.id, action: "PUNCH_OUT", entityType: "AttendanceSession", entityId: session.id,
        newValue: { punchOut: now.toISOString(), workedMinutes: Math.floor(durationMs / 60000) }, meta },
      tx,
    );
    return { session };
  }, TX_OPTIONS);

  if ("flagged" in result && result.flagged) {
    throw errors.conflict(
      `Your session started at ${formatTime(result.flagged.punchIn)} exceeded ${config.maxSessionHours} hours without a punch OUT and has been flagged for manager review. Please punch IN again to start a new session.`,
    );
  }
  const session = (result as { session: AttendanceSession }).session;
  return {
    session,
    message: `Punched OUT at ${formatTime(now)}`,
    warning: session.reviewFlag === "LONG_SESSION" ? `This session exceeded ${config.longSessionHours} hours and was flagged for review.` : undefined,
  };
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export async function getToday(employeeId: string, now: Date = new Date()) {
  const today = todayStr(now);
  const sessions = await prisma.attendanceSession.findMany({
    where: { employeeId, OR: [{ attendanceDate: dateToDb(today) }, { status: "OPEN" }] },
    orderBy: { punchIn: "asc" },
  });
  const todaySessions = sessions.filter((s) => dbToDate(s.attendanceDate) === today);
  const openSession = sessions.find(
    (s) => s.status === "OPEN" && now.getTime() - s.punchIn.getTime() <= MAX_SESSION_MS,
  );
  const summary = summarizeDay(today, todaySessions.map(toCalc), now);
  return {
    date: today,
    summary,
    sessions: todaySessions,
    openSession: openSession ?? null,
    /** An overnight session that started on a previous day and is still running. */
    carriedOverSession: openSession && dbToDate(openSession.attendanceDate) !== today ? openSession : null,
    periodLocked: await isPeriodLocked(prisma, today),
  };
}

export interface DayRow extends DaySummary {
  employee: { id: string; name: string; employeeCode: string; departmentName: string | null };
}

export interface DayRowQuery {
  from: string;
  to: string;
  status?: DayStatus;
  employeeId?: string;
  departmentId?: string;
  q?: string;
  page: number;
  pageSize: number;
}

/** Day-level attendance rows for every employee visible to the actor. */
export async function listDayRows(actor: Actor, query: DayRowQuery, now: Date = new Date()) {
  const userWhere: Prisma.UserWhereInput = {
    AND: [
      attendanceScope(actor),
      query.employeeId ? { id: query.employeeId } : {},
      query.departmentId ? { departmentId: query.departmentId } : {},
      query.q
        ? { OR: [{ name: { contains: query.q, mode: "insensitive" } }, { employeeCode: { contains: query.q, mode: "insensitive" } }] }
        : {},
    ],
  };
  const sessions = await prisma.attendanceSession.findMany({
    where: {
      attendanceDate: { gte: dateToDb(query.from), lte: dateToDb(query.to) },
      employee: userWhere,
    },
    include: { employee: { select: { id: true, name: true, employeeCode: true, department: { select: { name: true } } } } },
    orderBy: [{ attendanceDate: "desc" }, { punchIn: "asc" }],
  });

  const groups = new Map<string, typeof sessions>();
  for (const s of sessions) {
    const key = `${dbToDate(s.attendanceDate)}|${s.employeeId}`;
    const list = groups.get(key) ?? [];
    list.push(s);
    groups.set(key, list);
  }
  let rows: DayRow[] = [...groups.entries()].map(([key, list]) => {
    const date = key.split("|")[0];
    const e = list[0].employee;
    return {
      ...summarizeDay(date, list.map(toCalc), now),
      employee: { id: e.id, name: e.name, employeeCode: e.employeeCode, departmentName: e.department?.name ?? null },
    };
  });
  if (query.status) rows = rows.filter((r) => r.status === query.status);
  rows.sort((a, b) => (a.date === b.date ? a.employee.name.localeCompare(b.employee.name) : a.date < b.date ? 1 : -1));

  const total = rows.length;
  const start = (query.page - 1) * query.pageSize;
  return { total, page: query.page, pageSize: query.pageSize, rows: rows.slice(start, start + query.pageSize) };
}

/** Detailed sessions for one employee and day (used by the regularization dialog). */
export async function getDayDetail(actor: Actor, employeeId: string, date: string, now: Date = new Date()) {
  const employee = await assertCanAccessEmployee(actor, employeeId);
  const sessions = await prisma.attendanceSession.findMany({
    where: { employeeId, attendanceDate: dateToDb(date) },
    orderBy: { punchIn: "asc" },
    include: {
      regularizations: {
        orderBy: { createdAt: "desc" },
        include: { manager: { select: { name: true, employeeCode: true } } },
      },
    },
  });
  return {
    employee: { id: employee.id, name: employee.name, employeeCode: employee.employeeCode, departmentName: employee.department?.name ?? null },
    date,
    summary: summarizeDay(date, sessions.map(toCalc), now),
    sessions: sessions.map((s) => ({
      ...s,
      attendanceDate: dbToDate(s.attendanceDate),
      stale: s.status === "OPEN" && now.getTime() - s.punchIn.getTime() > MAX_SESSION_MS,
    })),
    periodLocked: await isPeriodLocked(prisma, date),
  };
}

/** Day summaries for a single employee in a date range (newest first). */
export async function employeeDays(employeeId: string, from: string, to: string, now: Date = new Date()) {
  const sessions = await prisma.attendanceSession.findMany({
    where: { employeeId, attendanceDate: { gte: dateToDb(from), lte: dateToDb(to) } },
    orderBy: { punchIn: "asc" },
  });
  return summarizeDays(sessions.map(toCalc), now);
}

export interface EmployeeMonthRow extends MonthSummary {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string | null;
  employeeStatus: string;
}

/**
 * Monthly attendance summary for every employee in scope.
 * Includes active employees with no records, and inactive employees who have records
 * in the month (so deactivation mid-month does not lose worked time).
 */
export async function monthlySummary(
  scope: Prisma.UserWhereInput,
  year: number,
  month: number,
  now: Date = new Date(),
  tx: Tx = prisma,
): Promise<EmployeeMonthRow[]> {
  const { from, to } = monthBounds(year, month);
  const range = { gte: dateToDb(from), lte: dateToDb(to) };
  const employees = await tx.user.findMany({
    where: {
      AND: [scope, { role: "EMPLOYEE" }, { OR: [{ status: "ACTIVE" }, { sessions: { some: { attendanceDate: range } } }] }],
    },
    select: { id: true, name: true, employeeCode: true, status: true, department: { select: { name: true } } },
    orderBy: [{ employeeCode: "asc" }],
  });
  const sessions = await tx.attendanceSession.findMany({
    where: { employeeId: { in: employees.map((e) => e.id) }, attendanceDate: range },
    orderBy: { punchIn: "asc" },
  });
  const byEmp = new Map<string, ReturnType<typeof toCalc>[]>();
  for (const s of sessions) {
    const list = byEmp.get(s.employeeId) ?? [];
    list.push(toCalc(s));
    byEmp.set(s.employeeId, list);
  }
  return employees.map((e) => ({
    employeeId: e.id,
    employeeCode: e.employeeCode,
    employeeName: e.name,
    departmentName: e.department?.name ?? null,
    employeeStatus: e.status,
    ...summarizeMonth(summarizeDays(byEmp.get(e.id) ?? [], now)),
  }));
}

export async function myMonthSummary(actor: Actor, year: number, month: number, now: Date = new Date()) {
  const { from, to } = monthBounds(year, month);
  const days = await employeeDays(actor.id, from, to, now);
  return { year, month, ...summarizeMonth(days), days };
}

/** Employees in scope whose sessions need attention (missing OUT / flagged). */
export async function missingPunches(actor: Actor, now: Date = new Date(), lookbackDays = 62) {
  const since = new Date(now.getTime() - lookbackDays * 86400_000);
  const sessions = await prisma.attendanceSession.findMany({
    where: {
      employee: attendanceScope(actor),
      punchIn: { gte: since },
      OR: [{ status: "INCOMPLETE" }, { status: "OPEN" }, { status: "COMPLETED", reviewFlag: { not: null } }],
    },
    include: { employee: { select: { id: true, name: true, employeeCode: true, department: { select: { name: true } } } } },
    orderBy: { punchIn: "desc" },
  });
  const today = todayStr(now);
  return sessions
    .map((s) => {
      const date = dbToDate(s.attendanceDate);
      const stale = s.status === "OPEN" && now.getTime() - s.punchIn.getTime() > MAX_SESSION_MS;
      let issue: "ACTIVE_NO_OUT" | "MISSING_OUT" | "LONG_SESSION";
      if (s.status === "OPEN" && !stale) issue = "ACTIVE_NO_OUT";
      else if (s.status === "COMPLETED") issue = "LONG_SESSION";
      else issue = "MISSING_OUT";
      return {
        sessionId: s.id,
        date,
        punchIn: s.punchIn,
        punchOut: s.punchOut,
        status: s.status,
        issue,
        isToday: date === today,
        canRegularize: issue !== "ACTIVE_NO_OUT",
        employee: { id: s.employee.id, name: s.employee.name, employeeCode: s.employee.employeeCode, departmentName: s.employee.department?.name ?? null },
      };
    });
}

/** Mark OPEN sessions older than the maximum session length as INCOMPLETE. */
export async function flagStaleSessions(now: Date = new Date(), actorId: string | null = null) {
  const cutoff = new Date(now.getTime() - MAX_SESSION_MS);
  const stale = await prisma.attendanceSession.findMany({ where: { status: "OPEN", punchIn: { lt: cutoff } }, select: { id: true, attendanceDate: true } });
  let flagged = 0;
  for (const s of stale) {
    try {
      await prisma.$transaction(async (tx) => {
        await assertPeriodOpen(tx, dbToDate(s.attendanceDate));
        const res = await tx.attendanceSession.updateMany({
          where: { id: s.id, status: "OPEN" },
          data: { status: "INCOMPLETE", reviewFlag: "MISSING_OUT" },
        });
        if (res.count) {
          flagged++;
          await writeAudit({ actorId, action: "ATTENDANCE_AUTO_FLAGGED", entityType: "AttendanceSession", entityId: s.id,
            oldValue: { status: "OPEN" }, newValue: { status: "INCOMPLETE", reviewFlag: "MISSING_OUT" } }, tx);
        }
      }, TX_OPTIONS);
    } catch {
      // Locked periods are skipped; lockPeriod() already converted their open sessions.
    }
  }
  return flagged;
}
