import { prisma } from "@/lib/prisma";
import { summarizeDay } from "@/lib/attendance-calc";
import { addDays, currentBusinessMonth, dateToDb, dbToDate, monthBounds, MONTH_NAMES, todayStr } from "@/lib/time";
import type { Actor } from "@/types";
import { attendanceScope, missingPunches } from "./attendance.service";

/**
 * Dashboard statistics computed from live attendance data for everyone in the actor's scope.
 * "Present today" = employees with at least one punch today (completed or in progress).
 * "Not checked in today" (shown as Absent Today) = active employees without any punch today.
 * No leave / holiday calendar exists, so this is not a formal absence.
 */
export async function dashboardStats(actor: Actor, now: Date = new Date()) {
  const scope = attendanceScope(actor);
  const today = todayStr(now);
  const cur = currentBusinessMonth(now);
  const monthStart = monthBounds(cur.year, cur.month).from;
  const trendFrom = addDays(today, -29);

  // 6-month window for the monthly overview.
  let y = cur.year;
  let m = cur.month - 5;
  while (m < 1) { m += 12; y--; }
  const sixMonthFrom = monthBounds(y, m).from;
  const queryFrom = sixMonthFrom < trendFrom ? sixMonthFrom : trendFrom;

  const [employees, sessions, lockedPeriods, departments] = await Promise.all([
    prisma.user.findMany({
      where: { AND: [scope, { status: "ACTIVE" }] },
      select: { id: true, name: true, employeeCode: true, departmentId: true, department: { select: { name: true } } },
    }),
    prisma.attendanceSession.findMany({
      where: { employee: scope, attendanceDate: { gte: dateToDb(queryFrom), lte: dateToDb(today) } },
      select: { id: true, employeeId: true, attendanceDate: true, punchIn: true, punchOut: true, status: true, reviewFlag: true },
    }),
    prisma.payrollPeriod.count({ where: { status: "LOCKED" } }),
    actor.role === "HR_ADMIN"
      ? prisma.department.findMany({ where: { status: "ACTIVE" }, select: { id: true, name: true, code: true } })
      : Promise.resolve([]),
  ]);

  // Group into employee-days.
  const dayMap = new Map<string, typeof sessions>();
  for (const s of sessions) {
    const key = `${dbToDate(s.attendanceDate)}|${s.employeeId}`;
    const list = dayMap.get(key) ?? [];
    list.push(s);
    dayMap.set(key, list);
  }
  const days = [...dayMap.entries()].map(([key, list]) => {
    const [date, employeeId] = key.split("|");
    return { employeeId, ...summarizeDay(date, list, now) };
  });

  const activeIds = new Set(employees.map((e) => e.id));
  const todayDays = days.filter((d) => d.date === today);
  const presentToday = new Set(todayDays.filter((d) => activeIds.has(d.employeeId)).map((d) => d.employeeId)).size;
  const activeNow = todayDays.filter((d) => d.isActive).length;
  const issues = await missingPunches(actor, now);
  const incompleteRecords = issues.filter((i) => i.canRegularize).length;

  const monthDays = days.filter((d) => d.date >= monthStart);
  const monthWorkedMinutes = monthDays.reduce((a, d) => a + d.workedMinutes, 0);

  // Daily trend (last 30 days).
  const dailyTrend: { date: string; present: number; incomplete: number; hours: number }[] = [];
  for (let d = trendFrom; d <= today; d = addDays(d, 1)) {
    const list = days.filter((x) => x.date === d);
    dailyTrend.push({
      date: d,
      present: list.filter((x) => x.present || x.isActive).length,
      incomplete: list.filter((x) => x.hasIncomplete).length,
      hours: Math.round((list.reduce((a, x) => a + x.workedMinutes, 0) / 60) * 10) / 10,
    });
  }

  // Monthly overview (last 6 months).
  const monthlyOverview: { month: string; presentDays: number; hours: number; incompleteDays: number }[] = [];
  for (let i = 0; i < 6; i++) {
    let mm = m + i;
    let yy = y;
    while (mm > 12) { mm -= 12; yy++; }
    const { from, to } = monthBounds(yy, mm);
    const list = days.filter((x) => x.date >= from && x.date <= to);
    monthlyOverview.push({
      month: `${MONTH_NAMES[mm - 1].slice(0, 3)} ${String(yy).slice(2)}`,
      presentDays: list.filter((x) => x.present).length,
      hours: Math.round(list.reduce((a, x) => a + x.workedMinutes, 0) / 60),
      incompleteDays: list.filter((x) => x.hasIncomplete).length,
    });
  }

  // Department distribution (this month): average present-days per employee, present today.
  const departmentDistribution = departments.map((dep) => {
    const members = employees.filter((e) => e.departmentId === dep.id);
    const ids = new Set(members.map((e) => e.id));
    const md = monthDays.filter((d) => ids.has(d.employeeId));
    return {
      department: dep.name,
      employees: members.length,
      presentToday: todayDays.filter((d) => ids.has(d.employeeId)).length,
      presentDays: md.filter((d) => d.present).length,
      hours: Math.round(md.reduce((a, d) => a + d.workedMinutes, 0) / 60),
    };
  });

  // Employee working hours (this month).
  const employeeHours = employees
    .map((e) => {
      const md = monthDays.filter((d) => d.employeeId === e.id);
      const minutes = md.reduce((a, d) => a + d.workedMinutes, 0);
      const present = md.filter((d) => d.present).length;
      return {
        employeeId: e.id,
        name: e.name,
        employeeCode: e.employeeCode,
        department: e.department?.name ?? null,
        hours: Math.round((minutes / 60) * 10) / 10,
        presentDays: present,
        avgHours: present ? Math.round((minutes / present / 60) * 10) / 10 : 0,
        incompleteDays: md.filter((d) => d.hasIncomplete).length,
        today: todayDays.find((d) => d.employeeId === e.id) ?? null,
      };
    })
    .sort((a, b) => b.hours - a.hours);

  return {
    today,
    month: cur,
    totals: {
      employees: employees.length,
      departments: actor.role === "HR_ADMIN" ? departments.length : undefined,
      presentToday,
      absentToday: Math.max(0, employees.length - presentToday),
      activeNow,
      incompleteRecords,
      lockedPeriods,
      monthWorkedMinutes,
    },
    dailyTrend,
    monthlyOverview,
    departmentDistribution,
    employeeHours,
    issues: issues.slice(0, 8),
  };
}

/** Count of items needing the user's attention (bell icon). */
export async function notificationsFor(actor: Actor, now: Date = new Date()) {
  if (actor.role === "EMPLOYEE") {
    const issues = await missingPunches(actor, now, 62);
    return issues
      .filter((i) => i.canRegularize)
      .map((i) => ({
        id: i.sessionId,
        title: i.issue === "LONG_SESSION" ? "Long session flagged for review" : "Missing punch OUT",
        body: `Your session on ${i.date} needs manager regularization.`,
        href: `/employee/attendance?from=${i.date}&to=${i.date}`,
      }));
  }
  const issues = (await missingPunches(actor, now, 62)).filter((i) => i.canRegularize);
  const base = actor.role === "HR_ADMIN" ? "/hr/attendance" : "/manager/attendance";
  return issues.slice(0, 10).map((i) => ({
    id: i.sessionId,
    title: `${i.employee.name} (${i.employee.employeeCode})`,
    body: `${i.issue === "LONG_SESSION" ? "Long session" : "Missing punch OUT"} on ${i.date}`,
    href: `${base}?from=${i.date}&to=${i.date}&employeeId=${i.employee.id}`,
  }));
}
