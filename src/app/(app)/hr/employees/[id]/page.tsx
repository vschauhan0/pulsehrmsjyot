import { notFound } from "next/navigation";
import { CalendarCheck2, Clock3, AlertTriangle, BadgeCheck } from "lucide-react";
import { requirePageUser } from "@/lib/auth/session";
import { getEmployee } from "@/services/employee.service";
import { myMonthSummary } from "@/services/attendance.service";
import { listPayrollPeriods } from "@/services/payroll.service";
import { readParams, type SearchParams } from "@/lib/search-params";
import { currentBusinessMonth, formatDateTime, formatMinutes, monthLabel } from "@/lib/time";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { MonthYearFields, parseMonth } from "@/components/reports/month-picker";
import { StatCard } from "@/components/shared/stat-card";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { DayTable } from "@/components/attendance/day-table";

export const metadata = { title: "Employee Details" };

export default async function HrEmployeeDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const user = await requirePageUser(["HR_ADMIN"]);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const emp = await getEmployee(user, id).catch(() => null);
  if (!emp) notFound();
  const cur = currentBusinessMonth();
  const { month, year } = parseMonth(await readParams(searchParams), cur);
  const actor = { id: emp.id, role: emp.role, departmentId: emp.departmentId, name: emp.name, employeeCode: emp.employeeCode };
  const [summary, periods] = await Promise.all([myMonthSummary(actor, year, month), listPayrollPeriods()]);
  const locked = periods.filter((p) => p.status === "LOCKED").map((p) => `${p.year}-${String(p.month).padStart(2, "0")}`);
  const rows = summary.days.map((d) => ({ ...d, employee: { id: emp.id, name: emp.name, employeeCode: emp.employeeCode, departmentName: emp.department?.name ?? null } }));

  return (
    <>
      <PageHeader
        title={emp.name}
        description={<span><span className="font-mono">{emp.employeeCode}</span> · {emp.designation ?? "—"} · {emp.department?.name ?? "No department"} · {emp.email}</span>}
        actions={<><StatusBadge status={emp.role} /><StatusBadge status={emp.status} /></>}
      />
      <div className="mb-4 grid gap-1 rounded-xl border bg-card p-4 text-sm shadow-xs sm:grid-cols-3">
        <p><span className="text-muted-foreground">Reports to:</span> {emp.manager ? `${emp.manager.name} (${emp.manager.employeeCode})` : "—"}</p>
        <p><span className="text-muted-foreground">Created:</span> {formatDateTime(emp.createdAt)}</p>
        <p><span className="text-muted-foreground">Last updated:</span> {formatDateTime(emp.updatedAt)}</p>
      </div>
      <FilterBar action={`/hr/employees/${emp.id}`}>
        <MonthYearFields month={month} year={year} maxYear={cur.year} />
      </FilterBar>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Days Present" value={summary.daysPresent} icon={CalendarCheck2} tone="success" />
        <StatCard label="Worked Hours" value={formatMinutes(summary.totalWorkedMinutes)} icon={Clock3} hint={`avg ${formatMinutes(summary.averageWorkedMinutes)}/day`} />
        <StatCard label="Incomplete Days" value={summary.incompleteDays} icon={AlertTriangle} tone={summary.incompleteDays ? "danger" : "muted"} />
        <StatCard label="Regularized Days" value={summary.regularizedDays} icon={BadgeCheck} tone="muted" />
      </div>
      <SectionCard title={`Attendance history · ${monthLabel(year, month)}`}>
        <DayTable rows={rows} showEmployee={false} lockedMonths={locked} />
      </SectionCard>
    </>
  );
}
