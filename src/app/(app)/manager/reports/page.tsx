import { Download } from "lucide-react";
import { requirePageUser } from "@/lib/auth/session";
import { monthlyRows } from "@/services/report.service";
import { periodStatusFor } from "@/services/payroll.service";
import { readParams, type SearchParams } from "@/lib/search-params";
import { currentBusinessMonth, monthLabel } from "@/lib/time";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { MonthYearFields, parseMonth } from "@/components/reports/month-picker";
import { SectionCard } from "@/components/shared/section-card";
import { PeriodBanner } from "@/components/shared/period-banner";
import { MonthlySummaryTable } from "@/components/reports/monthly-summary-table";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Department Monthly Report" };

export default async function ManagerReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser(["MANAGER"]);
  const cur = currentBusinessMonth();
  const { month, year } = parseMonth(await readParams(searchParams), cur);
  const [{ rows }, period] = await Promise.all([monthlyRows(user, year, month), periodStatusFor(year, month)]);
  const q = `month=${month}&year=${year}`;
  return (
    <>
      <PageHeader
        title="Department monthly report"
        description={`${user.departmentName ?? "Department"} · ${monthLabel(year, month)}`}
        actions={
          <>
            <Button asChild variant="outline" size="sm"><a href={`/api/reports/export?type=monthly&${q}`}><Download className="size-3.5" /> Monthly CSV</a></Button>
            <Button asChild variant="outline" size="sm"><a href={`/api/reports/export?type=hours&${q}`}><Download className="size-3.5" /> Daily hours CSV</a></Button>
            <Button asChild variant="outline" size="sm"><a href={`/api/reports/export?type=incomplete&${q}`}><Download className="size-3.5" /> Incomplete CSV</a></Button>
          </>
        }
      />
      <FilterBar action="/manager/reports">
        <MonthYearFields month={month} year={year} maxYear={cur.year} />
      </FilterBar>
      <PeriodBanner year={year} month={month} status={period.status} lockedAt={period.lockedAt} />
      <SectionCard title="Employee-wise summary" description={period.status === "LOCKED" ? "Values from the immutable payroll snapshot" : "Live values — period still open"}>
        <MonthlySummaryTable rows={rows} showDepartment={false} />
      </SectionCard>
    </>
  );
}
