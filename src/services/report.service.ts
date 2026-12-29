import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { DAY_STATUS_LABEL, MONTH_STATUS_LABEL, type MonthStatus } from "@/lib/attendance-calc";
import { dateToDb, dbToDate, formatDateTime, formatTime, minutesToHours, monthBounds, monthLabel } from "@/lib/time";
import type { Actor } from "@/types";
import { attendanceScope, listDayRows, monthlySummary } from "./attendance.service";
import { listPayrollPeriods, type SummaryRow } from "./payroll.service";

export const REPORT_TYPES = ["monthly", "department", "incomplete", "hours", "payroll-history"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const REPORT_LABELS: Record<ReportType, string> = {
  monthly: "Monthly employee attendance",
  department: "Department-wise attendance",
  incomplete: "Incomplete attendance",
  hours: "Daily working hours",
  "payroll-history": "Payroll lock history",
};

/** Escape a CSV cell and neutralize spreadsheet formula injection. */
export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

const statusLabel = (s: string) => MONTH_STATUS_LABEL[s as MonthStatus] ?? s;

/** Monthly rows for the actor's scope — snapshot data if the month is locked. */
export async function monthlyRows(actor: Actor, year: number, month: number, now = new Date()) {
  const period = await prisma.payrollPeriod.findUnique({ where: { year_month: { year, month } } });
  const scope = attendanceScope(actor);
  if (period?.status === "LOCKED") {
    const visible = await prisma.user.findMany({ where: scope, select: { id: true } });
    const ids = new Set(visible.map((v) => v.id));
    const snaps = await prisma.payrollAttendanceSnapshot.findMany({
      where: { payrollPeriodId: period.id },
      orderBy: { employeeCodeSnapshot: "asc" },
    });
    return {
      locked: true,
      rows: snaps.filter((s) => ids.has(s.employeeId)).map<SummaryRow>((s) => ({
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
      })),
    };
  }
  const live = await monthlySummary(scope, year, month, now);
  return { locked: false, rows: live as SummaryRow[] };
}

export async function buildCsv(actor: Actor, type: ReportType, year: number, month: number, now = new Date()) {
  const period = monthLabel(year, month);
  const slug = `${year}-${String(month).padStart(2, "0")}`;

  switch (type) {
    case "monthly": {
      const { locked, rows } = await monthlyRows(actor, year, month, now);
      return {
        filename: `pulsehr-monthly-attendance-${slug}.csv`,
        csv: toCsv(
          ["Period", "Period Status", "Employee ID", "Employee Name", "Department", "Days Present", "Total Worked Hours", "Incomplete Days", "Pending Review Days", "Regularized Days", "Attendance Status"],
          rows.map((r) => [period, locked ? "LOCKED" : "OPEN", r.employeeCode, r.employeeName, r.departmentName, r.daysPresent, minutesToHours(r.totalWorkedMinutes), r.incompleteDays, r.pendingReviewDays, r.regularizedDays, statusLabel(r.status)]),
        ),
      };
    }
    case "department": {
      const { rows } = await monthlyRows(actor, year, month, now);
      const byDept = new Map<string, SummaryRow[]>();
      for (const r of rows) {
        const k = r.departmentName ?? "Unassigned";
        byDept.set(k, [...(byDept.get(k) ?? []), r]);
      }
      return {
        filename: `pulsehr-department-attendance-${slug}.csv`,
        csv: toCsv(
          ["Period", "Department", "Employees", "Total Days Present", "Total Worked Hours", "Average Hours per Present Day", "Incomplete Days", "Regularized Days"],
          [...byDept.entries()].sort().map(([dept, list]) => {
            const present = list.reduce((a, r) => a + r.daysPresent, 0);
            const minutes = list.reduce((a, r) => a + r.totalWorkedMinutes, 0);
            return [period, dept, list.length, present, minutesToHours(minutes), present ? minutesToHours(minutes / present) : 0,
              list.reduce((a, r) => a + r.incompleteDays, 0), list.reduce((a, r) => a + r.regularizedDays, 0)];
          }),
        ),
      };
    }
    case "incomplete": {
      const { from, to } = monthBounds(year, month);
      const sessions = await prisma.attendanceSession.findMany({
        where: {
          employee: attendanceScope(actor),
          attendanceDate: { gte: dateToDb(from), lte: dateToDb(to) },
          OR: [{ status: "INCOMPLETE" }, { status: "OPEN" }, { status: "COMPLETED", reviewFlag: { not: null } }],
        },
        include: { employee: { select: { name: true, employeeCode: true, department: { select: { name: true } } } } },
        orderBy: [{ attendanceDate: "asc" }, { punchIn: "asc" }],
      });
      return {
        filename: `pulsehr-incomplete-attendance-${slug}.csv`,
        csv: toCsv(
          ["Date", "Employee ID", "Employee Name", "Department", "Punch IN", "Punch OUT", "Session Status", "Issue"],
          sessions.map((s) => [dbToDate(s.attendanceDate), s.employee.employeeCode, s.employee.name, s.employee.department?.name, formatDateTime(s.punchIn), formatDateTime(s.punchOut), s.status, s.reviewFlag ?? (s.status === "OPEN" ? "OPEN_SESSION" : "MISSING_OUT")]),
        ),
      };
    }
    case "hours": {
      const { from, to } = monthBounds(year, month);
      const { rows } = await listDayRows(actor, { from, to, page: 1, pageSize: 100000 }, now);
      rows.sort((a, b) => (a.employee.employeeCode === b.employee.employeeCode ? (a.date < b.date ? -1 : 1) : a.employee.employeeCode < b.employee.employeeCode ? -1 : 1));
      return {
        filename: `pulsehr-working-hours-${slug}.csv`,
        csv: toCsv(
          ["Date", "Employee ID", "Employee Name", "Department", "First IN", "Last OUT", "Sessions", "Worked Hours", "Worked Minutes", "Day Status"],
          rows.map((r) => [r.date, r.employee.employeeCode, r.employee.name, r.employee.departmentName, formatTime(r.firstIn), formatTime(r.lastOut), r.totalSessions, minutesToHours(r.workedMinutes), r.workedMinutes, DAY_STATUS_LABEL[r.status]]),
        ),
      };
    }
    case "payroll-history": {
      if (actor.role !== "HR_ADMIN") throw errors.forbidden();
      const periods = await listPayrollPeriods();
      return {
        filename: `pulsehr-payroll-lock-history.csv`,
        csv: toCsv(
          ["Period", "Status", "Locked By", "Locked At", "Snapshot Rows"],
          periods.map((p) => [p.label, p.status, p.locker ? `${p.locker.name} (${p.locker.employeeCode})` : "", formatDateTime(p.lockedAt), p._count.snapshots]),
        ),
      };
    }
  }
}
