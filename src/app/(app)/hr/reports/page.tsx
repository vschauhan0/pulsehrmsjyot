import { Download, FileText } from "lucide-react";
import { requirePageUser } from "@/lib/auth/session";
import { monthlyRows, REPORT_LABELS, REPORT_TYPES } from "@/services/report.service";
import { periodStatusFor } from "@/services/payroll.service";
import { listDepartments } from "@/services/department.service";
import { readParams, type SearchParams } from "@/lib/search-params";
import { currentBusinessMonth, monthLabel } from "@/lib/time";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { FilterField, NativeSelect } from "@/components/shared/form-controls";
import { MonthYearFields, parseMonth } from "@/components/reports/month-picker";
import { SectionCard } from "@/components/shared/section-card";
import { PeriodBanner } from "@/components/shared/period-banner";
import { MonthlySummaryTable } from "@/components/reports/monthly-summary-table";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Monthly Reports" };

export default async function HrReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser(["HR_ADMIN"]);
  const p = await readParams(searchParams);
  const cur = currentBusinessMonth();
  const { month, year } = parseMonth(p, cur);
  const [{ rows }, period, departments] = await Promise.all([monthlyRows(user, year, month), periodStatusFor(year, month), listDepartments()]);
  const dept = departments.find((d) => d.id === p.departmentId);
  const shown = dept ? rows.filter((r) => r.departmentName === dept.name) : rows;
  return (
    <>
      <PageHeader title="Monthly attendance reports" description={`Employee-wise monthly attendance for ${monthLabel(year, month)}`} />
      <FilterBar action="/hr/reports">
        <MonthYearFields month={month} year={year} maxYear={cur.year} />
        <FilterField label="Department">
          <NativeSelect name="departmentId" defaultValue={dept?.id ?? ""}>
            <option value="">All departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </NativeSelect>
        </FilterField>
      </FilterBar>
      <PeriodBanner year={year} month={month} status={period.status} lockedAt={period.lockedAt} />
      <SectionCard title="CSV exports" description="Downloads are generated on the server for the selected month" className="mb-6" bodyClassName="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-5">
        {REPORT_TYPES.map((t) => (
          <Button key={t} asChild variant="outline" className="h-auto justify-start py-2.5">
            <a href={`/api/reports/export?type=${t}&month=${month}&year=${year}`}>
              {t === "payroll-history" ? <FileText className="size-4" /> : <Download className="size-4" />}
              <span className="text-left text-xs whitespace-normal">{REPORT_LABELS[t]}</span>
            </a>
          </Button>
        ))}
      </SectionCard>
      <SectionCard title="Employee-wise monthly attendance" description={period.status === "LOCKED" ? "Immutable payroll snapshot" : "Live values"}>
        <MonthlySummaryTable rows={shown} />
      </SectionCard>
    </>
  );
}
