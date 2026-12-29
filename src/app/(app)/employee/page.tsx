import Link from "next/link";
import { CalendarCheck2, Clock3, Gauge, AlertTriangle, ArrowRight } from "lucide-react";
import { requirePageUser } from "@/lib/auth/session";
import { getToday, myMonthSummary } from "@/services/attendance.service";
import { periodStatusFor } from "@/services/payroll.service";
import { currentBusinessMonth, formatLongDate, formatMinutes, monthLabel, todayStr } from "@/lib/time";
import { PunchCard } from "@/components/attendance/punch-card";
import { StatCard } from "@/components/shared/stat-card";
import { SectionCard } from "@/components/shared/section-card";
import { PeriodBanner } from "@/components/shared/period-banner";
import { DayTable } from "@/components/attendance/day-table";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Employee Dashboard" };

export default async function EmployeeDashboard() {
  const user = await requirePageUser(["EMPLOYEE"]);
  const now = new Date();
  const cur = currentBusinessMonth(now);
  const [today, month, period] = await Promise.all([
    getToday(user.id, now),
    myMonthSummary(user, cur.year, cur.month, now),
    periodStatusFor(cur.year, cur.month),
  ]);
  const s = today.summary;
  const recent = month.days.slice(0, 7).map((d) => ({
    ...d,
    employee: { id: user.id, name: user.name, employeeCode: user.employeeCode, departmentName: user.departmentName },
  }));
  const incompleteDays = month.days.filter((d) => d.hasIncomplete);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{formatLongDate(todayStr(now))}</p>
          <h2 className="mt-0.5 text-2xl font-semibold tracking-tight">Welcome back, {user.name.split(" ")[0]}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            <span className="font-mono">{user.employeeCode}</span> · {user.designation ?? "Employee"} · {user.departmentName ?? "No department"}
          </p>
        </div>
      </div>

      {incompleteDays.length > 0 && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-medium">You have {incompleteDays.length} day(s) with incomplete attendance this month.</p>
            <p className="text-amber-800">Missing punch-outs are not counted as worked hours until your manager regularizes them: {incompleteDays.map((d) => d.date).join(", ")}.</p>
          </div>
        </div>
      )}

      <PunchCard
        date={today.date}
        dayStatus={s.totalSessions ? s.status : null}
        workedMinutes={s.workedMinutes}
        periodLocked={today.periodLocked}
        firstIn={s.firstIn?.toISOString() ?? null}
        lastOut={s.lastOut?.toISOString() ?? null}
        openSession={today.openSession ? { id: today.openSession.id, punchIn: today.openSession.punchIn.toISOString(), attendanceDate: today.openSession.attendanceDate.toISOString().slice(0, 10) } : null}
        sessions={today.sessions.map((x) => ({ id: x.id, punchIn: x.punchIn.toISOString(), punchOut: x.punchOut?.toISOString() ?? null, status: x.status, reviewFlag: x.reviewFlag }))}
      />

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold">{monthLabel(cur.year, cur.month)} summary</h3>
        </div>
        <PeriodBanner year={cur.year} month={cur.month} status={period.status} lockedAt={period.lockedAt} />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Days Present" value={month.daysPresent} icon={CalendarCheck2} tone="success" hint="Days with ≥ 1 completed session" />
          <StatCard label="Total Working Hours" value={formatMinutes(month.totalWorkedMinutes)} icon={Clock3} />
          <StatCard label="Average Working Hours" value={formatMinutes(month.averageWorkedMinutes)} icon={Gauge} tone="info" hint="Per present day" />
          <StatCard label="Incomplete Days" value={month.incompleteDays} icon={AlertTriangle} tone={month.incompleteDays ? "danger" : "muted"} hint="Missing punch OUT" />
        </div>
      </div>

      <SectionCard
        title="Recent attendance"
        description="Your latest days with punch records"
        actions={<Button asChild variant="outline" size="sm"><Link href="/employee/attendance">Full history <ArrowRight className="size-3.5" /></Link></Button>}
      >
        <DayTable rows={recent} />
      </SectionCard>
    </div>
  );
}
