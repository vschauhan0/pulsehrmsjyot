import { MAX_SESSION_MS } from "./config";

/**
 * Attendance calculation policy (pure functions, no I/O)
 * ======================================================
 * Session
 *  - A session belongs to the business date of its punch-IN (overnight sessions are
 *    attributed entirely to the day they started).
 *  - Only COMPLETED and REGULARIZED sessions count towards worked time.
 *  - An OPEN session younger than MAX_SESSION_HOURS is "in progress".
 *  - An OPEN session older than MAX_SESSION_HOURS, or an INCOMPLETE session, is a
 *    missed punch-out: it contributes 0 minutes and makes the day INCOMPLETE until
 *    a manager regularizes it.
 *
 * Day
 *  - present      = the day has at least one counted (completed/regularized) session.
 *  - status:
 *      IN_PROGRESS    an active session is running
 *      INCOMPLETE     contains a missed punch-out
 *      PENDING_REVIEW contains a completed session flagged for review (e.g. > 12h)
 *      REGULARIZED    every session is complete and at least one was regularized
 *      COMPLETE       every session is complete
 *  - A day can be both present and INCOMPLETE (e.g. one good session + one missing OUT).
 *  - Absence is NOT inferred from missing records: there is no working-day / leave
 *    calendar, so days without punches are simply "no record".
 */

export type SessionStatusValue = "OPEN" | "COMPLETED" | "INCOMPLETE" | "REGULARIZED";

export type DayStatus = "IN_PROGRESS" | "INCOMPLETE" | "PENDING_REVIEW" | "REGULARIZED" | "COMPLETE";

export const DAY_STATUS_LABEL: Record<DayStatus, string> = {
  IN_PROGRESS: "In Progress",
  INCOMPLETE: "Incomplete",
  PENDING_REVIEW: "Pending Review",
  REGULARIZED: "Regularized",
  COMPLETE: "Complete",
};

export interface SessionLike {
  id: string;
  punchIn: Date;
  punchOut: Date | null;
  status: SessionStatusValue;
  reviewFlag?: string | null;
}

export type EffectiveSessionState = "ACTIVE" | "MISSING_OUT" | "COUNTED";

export function effectiveState(s: SessionLike, now: Date): EffectiveSessionState {
  if (s.status === "COMPLETED" || s.status === "REGULARIZED") return "COUNTED";
  if (s.status === "INCOMPLETE") return "MISSING_OUT";
  // OPEN
  return now.getTime() - s.punchIn.getTime() > MAX_SESSION_MS ? "MISSING_OUT" : "ACTIVE";
}

export function sessionWorkedMs(s: SessionLike): number {
  if ((s.status === "COMPLETED" || s.status === "REGULARIZED") && s.punchOut) {
    return Math.max(0, s.punchOut.getTime() - s.punchIn.getTime());
  }
  return 0;
}

export interface DaySummary {
  date: string;
  firstIn: Date | null;
  lastOut: Date | null;
  totalSessions: number;
  completedSessions: number;
  workedMinutes: number;
  /** Minutes of the currently running session (informational, not counted). */
  activeMinutes: number;
  present: boolean;
  hasIncomplete: boolean;
  hasRegularized: boolean;
  hasPendingReview: boolean;
  isActive: boolean;
  status: DayStatus;
}

export function summarizeDay(date: string, sessions: SessionLike[], now: Date = new Date()): DaySummary {
  const sorted = [...sessions].sort((a, b) => a.punchIn.getTime() - b.punchIn.getTime());
  let workedMs = 0;
  let activeMs = 0;
  let completed = 0;
  let hasIncomplete = false;
  let hasRegularized = false;
  let hasPendingReview = false;
  let isActive = false;
  let lastOut: Date | null = null;

  for (const s of sorted) {
    const state = effectiveState(s, now);
    if (state === "COUNTED") {
      completed++;
      workedMs += sessionWorkedMs(s);
      if (s.punchOut && (!lastOut || s.punchOut > lastOut)) lastOut = s.punchOut;
      if (s.status === "REGULARIZED") hasRegularized = true;
      if (s.status === "COMPLETED" && s.reviewFlag) hasPendingReview = true;
    } else if (state === "ACTIVE") {
      isActive = true;
      activeMs += Math.max(0, now.getTime() - s.punchIn.getTime());
    } else {
      hasIncomplete = true;
    }
  }

  let status: DayStatus;
  if (isActive) status = "IN_PROGRESS";
  else if (hasIncomplete) status = "INCOMPLETE";
  else if (hasPendingReview) status = "PENDING_REVIEW";
  else if (hasRegularized) status = "REGULARIZED";
  else status = "COMPLETE";

  return {
    date,
    firstIn: sorted[0]?.punchIn ?? null,
    lastOut,
    totalSessions: sorted.length,
    completedSessions: completed,
    workedMinutes: Math.floor(workedMs / 60000),
    activeMinutes: Math.floor(activeMs / 60000),
    present: completed > 0,
    hasIncomplete,
    hasRegularized,
    hasPendingReview,
    isActive,
    status,
  };
}

/** Group sessions by their attendance date and summarize each day (newest first). */
export function summarizeDays(
  sessions: (SessionLike & { attendanceDate: string })[],
  now: Date = new Date(),
): DaySummary[] {
  const byDate = new Map<string, SessionLike[]>();
  for (const s of sessions) {
    const list = byDate.get(s.attendanceDate) ?? [];
    list.push(s);
    byDate.set(s.attendanceDate, list);
  }
  return [...byDate.entries()]
    .map(([date, list]) => summarizeDay(date, list, now))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

export type MonthStatus = "COMPLETE" | "NEEDS_REVIEW" | "NO_RECORDS";

export const MONTH_STATUS_LABEL: Record<MonthStatus, string> = {
  COMPLETE: "Complete",
  NEEDS_REVIEW: "Needs Review",
  NO_RECORDS: "No Records",
};

export interface MonthSummary {
  daysPresent: number;
  daysWithRecords: number;
  totalWorkedMinutes: number;
  averageWorkedMinutes: number;
  incompleteDays: number;
  pendingReviewDays: number;
  regularizedDays: number;
  status: MonthStatus;
}

export function summarizeMonth(days: DaySummary[]): MonthSummary {
  const daysPresent = days.filter((d) => d.present).length;
  const totalWorkedMinutes = days.reduce((a, d) => a + d.workedMinutes, 0);
  const incompleteDays = days.filter((d) => d.hasIncomplete).length;
  const pendingReviewDays = days.filter((d) => d.hasPendingReview).length;
  const regularizedDays = days.filter((d) => d.hasRegularized).length;
  let status: MonthStatus = "COMPLETE";
  if (days.length === 0) status = "NO_RECORDS";
  else if (incompleteDays > 0 || pendingReviewDays > 0) status = "NEEDS_REVIEW";
  return {
    daysPresent,
    daysWithRecords: days.length,
    totalWorkedMinutes,
    averageWorkedMinutes: daysPresent ? Math.round(totalWorkedMinutes / daysPresent) : 0,
    incompleteDays,
    pendingReviewDays,
    regularizedDays,
    status,
  };
}

export interface Interval {
  start: Date;
  end: Date | null;
}

/** Does [start, end) overlap any existing session? Sessions without an end are treated as a point. */
export function overlapsAny(start: Date, end: Date, others: Interval[]): boolean {
  return others.some((o) => {
    if (o.end) return o.start < end && o.end > start;
    return o.start >= start && o.start < end;
  });
}
