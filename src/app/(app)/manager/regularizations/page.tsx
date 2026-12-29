import { requirePageUser } from "@/lib/auth/session";
import { listRegularizations } from "@/services/regularization.service";
import { readParams, type SearchParams } from "@/lib/search-params";
import { isDateString } from "@/lib/time";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { FilterField } from "@/components/shared/form-controls";
import { SectionCard } from "@/components/shared/section-card";
import { Pagination } from "@/components/shared/pagination";
import { RegularizationHistory } from "@/components/attendance/regularization-history";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export const metadata = { title: "Regularization" };

export default async function RegularizationsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser(["MANAGER"]);
  const p = await readParams(searchParams);
  const page = Math.max(1, Number(p.page) || 1);
  const from = p.from && isDateString(p.from) ? p.from : undefined;
  const to = p.to && isDateString(p.to) ? p.to : undefined;
  const result = await listRegularizations(user, { from, to, q: p.q?.slice(0, 100), page, pageSize: 20 });
  return (
    <>
      <PageHeader
        title="Regularization history"
        description="Every correction is permanent: original punches, corrected punches, reason, remark, manager and timestamp."
        actions={<Button asChild size="sm"><Link href="/manager/attendance?status=INCOMPLETE">Regularize incomplete days</Link></Button>}
      />
      <FilterBar action="/manager/regularizations">
        <FilterField label="Search"><Input name="q" defaultValue={p.q} placeholder="Employee or reason" className="h-8" /></FilterField>
        <FilterField label="From"><Input type="date" name="from" defaultValue={from} className="h-8" /></FilterField>
        <FilterField label="To"><Input type="date" name="to" defaultValue={to} className="h-8" /></FilterField>
      </FilterBar>
      <SectionCard title={`${result.total} regularization(s)`}>
        <RegularizationHistory rows={result.rows} />
        <Pagination basePath="/manager/regularizations" params={{ q: p.q, from, to }} page={page} pageSize={20} total={result.total} />
      </SectionCard>
    </>
  );
}
