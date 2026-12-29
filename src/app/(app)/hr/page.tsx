import Link from "next/link";
import { Users, Building2, UserCheck, UserX, AlertTriangle, LockKeyhole, ArrowRight } from "lucide-react";
import { requirePageUser } from "@/lib/auth/session";
import { dashboardStats } from "@/services/dashboard.service";
import { formatLongDate, monthLabel } from "@/lib/time";
import { StatCard } from "@/components/shared/stat-card";
import { SectionCard } from "@/components/shared/section-card";
import { IssuesList } from "@/components/dashboard/issues-list";
import { DailyTrendChart, DepartmentChart, EmployeeHoursChart, MonthlyOverviewChart } from "@/components/dashboard/charts";
import { Button } from "@/components/ui/button";

export const metadata = { title: "HR Dashboard" };

export default async function HrDashboard() {
  const user = await requirePageUser(["HR_ADMIN"]);
  const s = await dashboardStats(user);
  const avg = s.employeeHours.length ? Math.round((s.employeeHours.reduce((a, e) => a + e.avgHours, 0) / s.employeeHours.filter((e) => e.presentDays).length || 0) * 10) / 10 : 0;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">{formatLongDate(s.today)}</p>
        <h2 className="mt-0.5 text-2xl font-semibold tracking-tight">Organization overview</h2>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Total Employees" value={s.totals.employees} icon={Users} hint="Active employee accounts" />
        <StatCard label="Departments" value={s.totals.departments ?? 0} icon={Building2} tone="info" />
        <StatCard label="Present Today" value={s.totals.presentToday} icon={UserCheck} tone="success" hint={`${s.totals.activeNow} punched in now`} />
        <StatCard label="Absent Today" value={s.totals.absentToday} icon={UserX} tone="muted" hint="No punch recorded" />
        <StatCard label="Incomplete Records" value={s.totals.incompleteRecords} icon={AlertTriangle} tone={s.totals.incompleteRecords ? "danger" : "muted"} hint="Missing OUT / flagged" />
        <StatCard label="Locked Periods" value={s.totals.lockedPeriods} icon={LockKeyhole} tone="default" />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <SectionCard className="xl:col-span-2" title="Daily attendance trend" description="Last 30 days" bodyClassName="p-4">
          <DailyTrendChart data={s.dailyTrend} />
        </SectionCard>
        <SectionCard
          title="Needs attention"
          description="Incomplete and flagged sessions"
          actions={<Button asChild size="sm" variant="outline"><Link href="/hr/attendance?status=INCOMPLETE">All <ArrowRight className="size-3.5" /></Link></Button>}
        >
          <IssuesList issues={s.issues} base="/hr/attendance" />
        </SectionCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <SectionCard title="Department-wise attendance" description={monthLabel(s.month.year, s.month.month)} bodyClassName="p-4">
          <DepartmentChart data={s.departmentDistribution} />
        </SectionCard>
        <SectionCard title="Monthly attendance overview" description="Last 6 months" bodyClassName="p-4">
          <MonthlyOverviewChart data={s.monthlyOverview} />
        </SectionCard>
      </div>

      <SectionCard title="Employee working hours" description={`${monthLabel(s.month.year, s.month.month)} to date · average ${avg} h per present day`} bodyClassName="p-4">
        <EmployeeHoursChart data={s.employeeHours.map((e) => ({ name: e.name, hours: e.hours, avgHours: e.avgHours }))} />
      </SectionCard>
    </div>
  );
}
