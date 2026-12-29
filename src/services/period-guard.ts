import { Prisma } from "@prisma/client";
import type { Tx } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { yearMonthOf } from "@/lib/time";

/**
 * Concurrency control between attendance writes and payroll locking
 * -----------------------------------------------------------------
 * Every attendance mutation runs inside a transaction that first takes a
 * SHARE lock on the payroll_periods row of the affected month (creating the row
 * as OPEN if needed). Locking a period takes an UPDATE lock on that same row.
 *
 *  - Attendance writes in the same month can proceed concurrently (share locks are compatible).
 *  - A lock request waits until in-flight attendance writes commit, then sees their data
 *    in the snapshot it generates.
 *  - Attendance writes that arrive while a lock is in progress wait for it, then re-read the
 *    row, observe status = LOCKED and are rejected.
 *
 * The database trigger `pulsehr_assert_period_open` is an additional backstop.
 */
export async function assertPeriodOpen(tx: Tx, attendanceDate: string): Promise<void> {
  const { year, month } = yearMonthOf(attendanceDate);
  await tx.$executeRaw`
    INSERT INTO payroll_periods (id, month, year, status, created_at, updated_at)
    VALUES (gen_random_uuid(), ${month}, ${year}, 'OPEN', now(), now())
    ON CONFLICT (year, month) DO NOTHING`;
  const rows = await tx.$queryRaw<{ status: string }[]>`
    SELECT status::text AS status FROM payroll_periods
    WHERE year = ${year} AND month = ${month}
    FOR SHARE`;
  if (rows[0]?.status === "LOCKED") throw errors.locked();
}

/** Non-locking read used for display / early validation. */
export async function isPeriodLocked(tx: Tx, attendanceDate: string): Promise<boolean> {
  const { year, month } = yearMonthOf(attendanceDate);
  const p = await tx.payrollPeriod.findUnique({ where: { year_month: { year, month } }, select: { status: true } });
  return p?.status === "LOCKED";
}

/** Serialize attendance writes for one employee (prevents concurrent double punches). */
export async function lockEmployee(tx: Tx, employeeId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${employeeId}, 0))`;
}

export const TX_OPTIONS = {
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
  maxWait: 10_000,
  timeout: 20_000,
} as const;
