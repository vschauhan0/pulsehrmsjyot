import Link from "next/link";
import { Users, UserCheck, UserX, AlertTriangle, Clock3, ArrowRight } from "lucide-react";
import { requirePageUser } from "@/lib/auth/session";
import { dashboardStats } from "@/services/dashboard.service";
import { formatLongDate, formatMinutes, formatTime, monthLabel } from "@/lib/time";
import { StatCard } from "@/components/shared/stat-card";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { IssuesList } from "@/components/dashboard/issues-list";
import { DailyTrendChart, EmployeeHoursChart } from "@/components/dashboard/charts";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Manager Dashboard" };

export default async function ManagerDashboard() {
  const user = await requirePageUser(["MANAGER"]);
  const s = await dashboardStats(user);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">{formatLongDate(s.today)}</p>
        <h2 className="mt-0.5 text-2xl font-semibold tracking-tight">{user.departmentName ?? "No department assigned"}</h2>
        <p className="mt-1 text-sm text-muted-foreground">Department attendance overview for {user.name}</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Department Employees" value={s.totals.employees} icon={Users} />
        <StatCard label="Present Today" value={s.totals.presentToday} icon={UserCheck} tone="success" hint={`${s.totals.activeNow} currently punched in`} />
        <StatCard label="Absent Today" value={s.totals.absentToday} icon={UserX} tone="muted" hint="No punch recorded today" />
        <StatCard label="Incomplete Attendance" value={s.totals.incompleteRecords} icon={AlertTriangle} tone={s.totals.incompleteRecords ? "danger" : "muted"} hint="Sessions needing regularization" />
        <StatCard label="Department Hours" value={formatMinutes(s.totals.monthWorkedMinutes)} icon={Clock3} tone="info" hint={monthLabel(s.month.year, s.month.month)} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <SectionCard className="xl:col-span-2" title="Daily attendance (last 30 days)" description="Employees with punches vs. days with a missing punch OUT" bodyClassName="p-4">
          <DailyTrendChart data={s.dailyTrend} />
        </SectionCard>
        <SectionCard
          title="Missing punch detection"
          description="Missing OUT, open sessions and flagged long sessions"
          actions={<Button asChild size="sm" variant="outline"><Link href="/manager/attendance?status=INCOMPLETE">Review <ArrowRight className="size-3.5" /></Link></Button>}
        >
          <IssuesList issues={s.issues} base="/manager/attendance" />
        </SectionCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <SectionCard title="Today’s team status">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Employee</TableHead>
                  <TableHead>First IN</TableHead>
                  <TableHead className="text-right">Worked</TableHead>
                  <TableHead className="pr-4">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {s.employeeHours.map((e) => (
                  <TableRow key={e.employeeId}>
                    <TableCell className="pl-4"><span className="font-medium">{e.name}</span> <span className="font-mono text-xs text-muted-foreground">{e.employeeCode}</span></TableCell>
                    <TableCell className="tabular-nums">{formatTime(e.today?.firstIn)}</TableCell>
                    <TableCell className="text-right tabular-nums">{e.today ? formatMinutes(e.today.workedMinutes) : "—"}</TableCell>
                    <TableCell className="pr-4">{e.today ? <StatusBadge status={e.today.status} /> : <span className="text-xs text-muted-foreground">Not checked in</span>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </SectionCard>
        <SectionCard title="Employee working hours" description={`${monthLabel(s.month.year, s.month.month)} to date`} bodyClassName="p-4">
          <EmployeeHoursChart data={s.employeeHours.map((e) => ({ name: e.name, hours: e.hours, avgHours: e.avgHours }))} />
        </SectionCard>
      </div>
    </div>
  );
}
