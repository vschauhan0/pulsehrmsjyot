import { CalendarCheck2, Clock3, Gauge, AlertTriangle, BadgeCheck, Download } from "lucide-react";
import { requirePageUser } from "@/lib/auth/session";
import { myMonthSummary } from "@/services/attendance.service";
import { periodStatusFor } from "@/services/payroll.service";
import { readParams, type SearchParams } from "@/lib/search-params";
import { currentBusinessMonth, formatMinutes, monthLabel } from "@/lib/time";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { MonthYearFields, parseMonth } from "@/components/reports/month-picker";
import { StatCard } from "@/components/shared/stat-card";
import { SectionCard } from "@/components/shared/section-card";
import { PeriodBanner } from "@/components/shared/period-banner";
import { DayTable } from "@/components/attendance/day-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Monthly Report" };

export default async function EmployeeReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser(["EMPLOYEE"]);
  const cur = currentBusinessMonth();
  const { month, year } = parseMonth(await readParams(searchParams), cur);
  const [summary, period] = await Promise.all([myMonthSummary(user, year, month), periodStatusFor(year, month)]);
  const rows = summary.days.map((d) => ({ ...d, employee: { id: user.id, name: user.name, employeeCode: user.employeeCode, departmentName: user.departmentName } }));

  return (
    <>
      <PageHeader
        title="Monthly attendance summary"
        description={monthLabel(year, month)}
        actions={
          <Button asChild variant="outline" size="sm">
            <a href={`/api/reports/export?type=hours&month=${month}&year=${year}`}><Download className="size-3.5" /> Export CSV</a>
          </Button>
        }
      />
      <FilterBar action="/employee/reports">
        <MonthYearFields month={month} year={year} maxYear={cur.year} />
      </FilterBar>
      <PeriodBanner year={year} month={month} status={period.status} lockedAt={period.lockedAt} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Days Present" value={summary.daysPresent} icon={CalendarCheck2} tone="success" />
        <StatCard label="Total Working Hours" value={formatMinutes(summary.totalWorkedMinutes)} icon={Clock3} />
        <StatCard label="Average per Day" value={formatMinutes(summary.averageWorkedMinutes)} icon={Gauge} tone="info" />
        <StatCard label="Incomplete Days" value={summary.incompleteDays} icon={AlertTriangle} tone={summary.incompleteDays ? "danger" : "muted"} />
        <StatCard label="Regularized Days" value={summary.regularizedDays} icon={BadgeCheck} tone="muted" />
      </div>
      <SectionCard title="Daily breakdown" actions={<StatusBadge status={summary.status} />}>
        <DayTable rows={rows} lockedMonths={period.status === "LOCKED" ? [`${year}-${String(month).padStart(2, "0")}`] : []} />
      </SectionCard>
    </>
  );
}
