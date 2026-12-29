import { notFound } from "next/navigation";
import { Download, Lock } from "lucide-react";
import { requirePageUser } from "@/lib/auth/session";
import { getPayrollPeriod } from "@/services/payroll.service";
import { formatDateTime, formatMinutes } from "@/lib/time";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { MonthlySummaryTable } from "@/components/reports/monthly-summary-table";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Payroll Snapshot" };

export default async function PayrollDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser(["HR_ADMIN"]);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await getPayrollPeriod(id).catch(() => null);
  if (!data) notFound();
  const { period, rows, totals } = data;
  return (
    <>
      <PageHeader
        title={`Payroll period · ${period.label}`}
        description={period.status === "LOCKED" ? `Locked by ${period.locker?.name ?? "—"} on ${formatDateTime(period.lockedAt)}. Snapshot values are preserved even if employee or department details change later.` : "This period is still open."}
        actions={
          <>
            <StatusBadge status={period.status} kind="period" />
            <Button asChild size="sm" variant="outline"><a href={`/api/reports/export?type=monthly&month=${period.month}&year=${period.year}`}><Download className="size-3.5" /> CSV</a></Button>
          </>
        }
      />
      {period.status === "LOCKED" && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <Lock className="size-4" /> Locked period — attendance punches, regularizations and edits for {period.label} are rejected by the application and the database.
        </div>
      )}
      <div className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-4">
        {[["Employees", totals.employees], ["Days present", totals.daysPresent], ["Worked hours", formatMinutes(totals.totalWorkedMinutes)], ["Incomplete days", totals.incompleteDays]].map(([k, v]) => (
          <div key={String(k)} className="bg-card px-4 py-3"><p className="text-xs text-muted-foreground">{k}</p><p className="text-lg font-semibold tabular-nums">{v}</p></div>
        ))}
      </div>
      <SectionCard title="Immutable attendance snapshot" description={data.generatedAt ? `Generated ${formatDateTime(data.generatedAt)}` : undefined}>
        <MonthlySummaryTable rows={rows} />
      </SectionCard>
    </>
  );
}
