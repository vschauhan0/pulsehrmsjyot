import { requirePageUser } from "@/lib/auth/session";
import { listDayRows } from "@/services/attendance.service";
import { listPayrollPeriods } from "@/services/payroll.service";
import { readParams, type SearchParams } from "@/lib/search-params";
import { resolveRange } from "@/lib/range";
import { isDateString, formatDate, formatMinutes } from "@/lib/time";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { FilterField } from "@/components/shared/form-controls";
import { DayStatusField, parseDayStatus } from "@/components/shared/day-status-select";
import { SectionCard } from "@/components/shared/section-card";
import { Pagination } from "@/components/shared/pagination";
import { DayTable } from "@/components/attendance/day-table";
import { Input } from "@/components/ui/input";

export const metadata = { title: "My Attendance" };

export default async function MyAttendancePage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser(["EMPLOYEE"]);
  const p = await readParams(searchParams);
  const month = p.month && /^\d{4}-\d{2}$/.test(p.month) ? p.month : undefined;
  const range = resolveRange({
    from: p.from && isDateString(p.from) ? p.from : undefined,
    to: p.to && isDateString(p.to) ? p.to : undefined,
    ...(month ? { year: Number(month.slice(0, 4)), month: Number(month.slice(5, 7)) } : {}),
  });
  const page = Math.max(1, Number(p.page) || 1);
  const status = parseDayStatus(p.status);
  const [result, periods] = await Promise.all([
    listDayRows(user, { ...range, status, page, pageSize: 20 }),
    listPayrollPeriods(),
  ]);
  const locked = periods.filter((x) => x.status === "LOCKED").map((x) => `${x.year}-${String(x.month).padStart(2, "0")}`);
  const totalMinutes = result.rows.reduce((a, r) => a + r.workedMinutes, 0);

  return (
    <>
      <PageHeader title="My attendance history" description={`Showing ${formatDate(range.from)} – ${formatDate(range.to)}. Previously submitted punches cannot be edited; contact your manager for corrections.`} />
      <FilterBar action="/employee/attendance">
        <FilterField label="Month"><Input type="month" name="month" defaultValue={month} className="h-8" /></FilterField>
        <FilterField label="From"><Input type="date" name="from" defaultValue={p.from} className="h-8" /></FilterField>
        <FilterField label="To"><Input type="date" name="to" defaultValue={p.to} className="h-8" /></FilterField>
        <DayStatusField value={status} />
      </FilterBar>
      <SectionCard title={`${result.total} day(s)`} description={`Worked time on this page: ${formatMinutes(totalMinutes)}`}>
        <DayTable rows={result.rows} lockedMonths={locked} />
        <Pagination basePath="/employee/attendance" params={{ month, from: p.from, to: p.to, status }} page={page} pageSize={20} total={result.total} />
      </SectionCard>
    </>
  );
}
