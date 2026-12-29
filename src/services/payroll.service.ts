import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { currentBusinessMonth, dateToDb, isMonthEnded, monthBounds, monthLabel } from "@/lib/time";
import type { Actor, RequestMeta } from "@/types";
import { writeAudit } from "./audit.service";
import { monthlySummary, type EmployeeMonthRow } from "./attendance.service";

export interface SummaryRow {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string | null;
  daysPresent: number;
  totalWorkedMinutes: number;
  incompleteDays: number;
  pendingReviewDays: number;
  regularizedDays: number;
  status: string;
}

export function totalsOf(rows: SummaryRow[]) {
  return {
    employees: rows.length,
    daysPresent: rows.reduce((a, r) => a + r.daysPresent, 0),
    totalWorkedMinutes: rows.reduce((a, r) => a + r.totalWorkedMinutes, 0),
    incompleteDays: rows.reduce((a, r) => a + r.incompleteDays, 0),
    pendingReviewDays: rows.reduce((a, r) => a + r.pendingReviewDays, 0),
    regularizedDays: rows.reduce((a, r) => a + r.regularizedDays, 0),
    employeesNeedingReview: rows.filter((r) => r.status === "NEEDS_REVIEW").length,
  };
}

const fromLive = (r: EmployeeMonthRow): SummaryRow => ({
  employeeId: r.employeeId,
  employeeCode: r.employeeCode,
  employeeName: r.employeeName,
  departmentName: r.departmentName,
  daysPresent: r.daysPresent,
  totalWorkedMinutes: r.totalWorkedMinutes,
  incompleteDays: r.incompleteDays,
  pendingReviewDays: r.pendingReviewDays,
  regularizedDays: r.regularizedDays,
  status: r.status,
});

export async function listPayrollPeriods() {
  const periods = await prisma.payrollPeriod.findMany({
    orderBy: [{ year: "desc" }, { month: "desc" }],
    include: { locker: { select: { name: true, employeeCode: true } }, _count: { select: { snapshots: true } } },
  });
  return periods.map((p) => ({ ...p, label: monthLabel(p.year, p.month) }));
}

export function lockEligibility(year: number, month: number, status: string, now: Date = new Date()) {
  if (status === "LOCKED") return { canLock: false, reason: "This period is already locked." };
  if (!isMonthEnded(year, month, now)) {
    return { canLock: false, reason: "A payroll period can only be locked after the month has ended." };
  }
  return { canLock: true, reason: null as string | null };
}

export interface GenerateInput {
  year: number;
  month: number;
  departmentId?: string | null;
  employeeId?: string | null;
}

/**
 * Generate the monthly attendance summary.
 * - Idempotent: repeated generation for the same month reuses the same payroll period row
 *   (unique on year+month) and never creates duplicates.
 * - For a LOCKED period the immutable snapshot is returned instead of live data.
 */
export async function generateSummary(actor: Actor, input: GenerateInput, meta: RequestMeta = {}, now: Date = new Date()) {
  if (actor.role !== "HR_ADMIN") throw errors.forbidden();
  const cur = currentBusinessMonth(now);
  if (input.year > cur.year || (input.year === cur.year && input.month > cur.month)) {
    throw errors.unprocessable("Cannot generate a summary for a future month.");
  }

  const period = await prisma.payrollPeriod.upsert({
    where: { year_month: { year: input.year, month: input.month } },
    create: { year: input.year, month: input.month },
    update: {},
    include: { locker: { select: { name: true, employeeCode: true } } },
  });

  let rows: SummaryRow[];
  let source: "LIVE" | "SNAPSHOT";
  if (period.status === "LOCKED") {
    source = "SNAPSHOT";
    const snaps = await prisma.payrollAttendanceSnapshot.findMany({
      where: {
        payrollPeriodId: period.id,
        ...(input.employeeId ? { employeeId: input.employeeId } : {}),
        ...(input.departmentId ? { employee: { departmentId: input.departmentId } } : {}),
      },
      orderBy: { employeeCodeSnapshot: "asc" },
    });
    rows = snaps.map((s) => ({
      employeeId: s.employeeId,
      employeeCode: s.employeeCodeSnapshot,
      employeeName: s.employeeNameSnapshot,
      departmentName: s.departmentNameSnapshot,
      daysPresent: s.daysPresent,
      totalWorkedMinutes: s.totalWorkedMinutes,
      incompleteDays: s.incompleteDays,
      pendingReviewDays: s.pendingReviewDays,
      regularizedDays: s.regularizedDays,
      status: s.attendanceStatus,
    }));
  } else {
    source = "LIVE";
    const scope: Prisma.UserWhereInput = {
      ...(input.departmentId ? { departmentId: input.departmentId } : {}),
      ...(input.employeeId ? { id: input.employeeId } : {}),
    };
    rows = (await monthlySummary(scope, input.year, input.month, now)).map(fromLive);
  }

  await writeAudit({
    actorId: actor.id,
    action: "PAYROLL_SUMMARY_GENERATED",
    entityType: "PayrollPeriod",
    entityId: period.id,
    newValue: { period: monthLabel(input.year, input.month), source, employees: rows.length, filters: { departmentId: input.departmentId ?? null, employeeId: input.employeeId ?? null } },
    meta,
  });

  return {
    period: { ...period, label: monthLabel(period.year, period.month) },
    source,
    rows,
    totals: totalsOf(rows),
    ...lockEligibility(period.year, period.month, period.status, now),
  };
}

/**
 * Lock a payroll period. Runs in a single transaction:
 *  1. SELECT ... FOR UPDATE on the period row — waits for in-flight attendance writes
 *     (which hold FOR SHARE on the same row) and blocks new ones until commit.
 *  2. Converts any still-OPEN sessions of that month to INCOMPLETE (missed punch-out).
 *  3. Computes the summary for every employee and stores it as an immutable snapshot.
 *  4. Marks the period LOCKED with the locking administrator and timestamp.
 */
export async function lockPeriod(actor: Actor, periodId: string, meta: RequestMeta = {}, now: Date = new Date()) {
  if (actor.role !== "HR_ADMIN") throw errors.forbidden();

  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string; year: number; month: number; status: string }[]>`
      SELECT id, year, month, status::text AS status FROM payroll_periods WHERE id = ${periodId}::uuid FOR UPDATE`;
    const p = rows[0];
    if (!p) throw errors.notFound("Payroll period not found");
    if (p.status === "LOCKED") throw errors.conflict(`${monthLabel(p.year, p.month)} is already locked.`);
    const elig = lockEligibility(p.year, p.month, p.status, now);
    if (!elig.canLock) throw errors.unprocessable(elig.reason!);

    const { from, to } = monthBounds(p.year, p.month);
    const range = { gte: dateToDb(from), lte: dateToDb(to) };
    const stillOpen = await tx.attendanceSession.findMany({ where: { status: "OPEN", attendanceDate: range }, select: { id: true } });
    if (stillOpen.length) {
      await tx.attendanceSession.updateMany({
        where: { id: { in: stillOpen.map((s) => s.id) } },
        data: { status: "INCOMPLETE", reviewFlag: "MISSING_OUT" },
      });
      for (const s of stillOpen) {
        await writeAudit({ actorId: actor.id, action: "ATTENDANCE_AUTO_FLAGGED", entityType: "AttendanceSession", entityId: s.id,
          oldValue: { status: "OPEN" }, newValue: { status: "INCOMPLETE", reviewFlag: "MISSING_OUT", reason: "Payroll lock" }, meta }, tx);
      }
    }

    const summary = (await monthlySummary({}, p.year, p.month, now, tx)).map(fromLive);
    const generatedAt = new Date();
    if (summary.length) {
      await tx.payrollAttendanceSnapshot.createMany({
        data: summary.map((r) => ({
          payrollPeriodId: p.id,
          employeeId: r.employeeId,
          employeeCodeSnapshot: r.employeeCode,
          employeeNameSnapshot: r.employeeName,
          departmentNameSnapshot: r.departmentName,
          daysPresent: r.daysPresent,
          totalWorkedMinutes: r.totalWorkedMinutes,
          incompleteDays: r.incompleteDays,
          regularizedDays: r.regularizedDays,
          pendingReviewDays: r.pendingReviewDays,
          attendanceStatus: r.status,
          generatedAt,
        })),
      });
    }
    const locked = await tx.payrollPeriod.update({
      where: { id: p.id },
      data: { status: "LOCKED", lockedBy: actor.id, lockedAt: generatedAt },
    });
    const totals = totalsOf(summary);
    await writeAudit({
      actorId: actor.id,
      action: "PAYROLL_LOCKED",
      entityType: "PayrollPeriod",
      entityId: p.id,
      oldValue: { status: "OPEN" },
      newValue: { status: "LOCKED", period: monthLabel(p.year, p.month), lockedAt: generatedAt.toISOString(), snapshotRows: summary.length, autoFlaggedOpenSessions: stillOpen.length, totals },
      meta,
    }, tx);
    return { period: { ...locked, label: monthLabel(p.year, p.month) }, snapshotRows: summary.length, totals };
  }, { maxWait: 10_000, timeout: 60_000 });
}

export async function getPayrollPeriod(id: string, now: Date = new Date()) {
  const period = await prisma.payrollPeriod.findUnique({
    where: { id },
    include: { locker: { select: { name: true, employeeCode: true } } },
  });
  if (!period) throw errors.notFound("Payroll period not found");
  const snapshots = await prisma.payrollAttendanceSnapshot.findMany({
    where: { payrollPeriodId: id },
    orderBy: { employeeCodeSnapshot: "asc" },
  });
  const rows: SummaryRow[] = snapshots.map((s) => ({
    employeeId: s.employeeId,
    employeeCode: s.employeeCodeSnapshot,
    employeeName: s.employeeNameSnapshot,
    departmentName: s.departmentNameSnapshot,
    daysPresent: s.daysPresent,
    totalWorkedMinutes: s.totalWorkedMinutes,
    incompleteDays: s.incompleteDays,
    pendingReviewDays: s.pendingReviewDays,
    regularizedDays: s.regularizedDays,
    status: s.attendanceStatus,
  }));
  return {
    period: { ...period, label: monthLabel(period.year, period.month) },
    rows,
    totals: totalsOf(rows),
    generatedAt: snapshots[0]?.generatedAt ?? null,
    ...lockEligibility(period.year, period.month, period.status, now),
  };
}

export async function periodStatusFor(year: number, month: number) {
  const p = await prisma.payrollPeriod.findUnique({ where: { year_month: { year, month } }, select: { status: true, lockedAt: true } });
  return p ?? { status: "OPEN" as const, lockedAt: null };
}
