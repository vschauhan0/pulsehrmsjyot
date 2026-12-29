import Link from "next/link";
import { Download, LockKeyhole } from "lucide-react";
import { requirePageUser } from "@/lib/auth/session";
import { listPayrollPeriods } from "@/services/payroll.service";
import { listDepartments } from "@/services/department.service";
import { listEmployeeOptions } from "@/services/employee.service";
import { currentBusinessMonth, formatDateTime } from "@/lib/time";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { PayrollGenerator } from "@/components/hr/payroll-generator";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Payroll Lock" };

export default async function PayrollPage() {
  const user = await requirePageUser(["HR_ADMIN"]);
  const cur = currentBusinessMonth();
  const prev = cur.month === 1 ? { year: cur.year - 1, month: 12 } : { year: cur.year, month: cur.month - 1 };
  const [periods, departments, employees] = await Promise.all([listPayrollPeriods(), listDepartments(), listEmployeeOptions(user)]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monthly payroll lock"
        description="Generate the monthly attendance summary, review it, then lock the period. Locked periods are immutable — they cannot be reopened from the application."
      />
      <PayrollGenerator
        departments={departments.map((d) => ({ id: d.id, name: d.name }))}
        employees={employees}
        defaultMonth={prev.month}
        defaultYear={prev.year}
        maxYear={cur.year}
      />
      <SectionCard
        title="Payroll periods"
        description="Lock history and current period status"
        actions={<Button asChild size="sm" variant="outline"><a href={`/api/reports/export?type=payroll-history&month=${cur.month}&year=${cur.year}`}><Download className="size-3.5" /> Lock history CSV</a></Button>}
      >
        {periods.length === 0 ? <EmptyState icon={LockKeyhole} title="No payroll periods yet" description="Periods are created when attendance is recorded or a summary is generated." /> : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Period</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Locked By</TableHead>
                  <TableHead>Locked At</TableHead>
                  <TableHead className="text-right">Snapshot Rows</TableHead>
                  <TableHead className="pr-4 text-right">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {periods.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="pl-4 font-medium">{p.label}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={p.status} kind="period" />
                        {p.status === "LOCKED" && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-amber-900 uppercase">Read-only</span>}
                      </div>
                    </TableCell>
                    <TableCell>{p.locker ? `${p.locker.name} (${p.locker.employeeCode})` : "—"}</TableCell>
                    <TableCell className="tabular-nums">{formatDateTime(p.lockedAt)}</TableCell>
                    <TableCell className="text-right tabular-nums">{p._count.snapshots || "—"}</TableCell>
                    <TableCell className="pr-4 text-right">
                      {p.status === "LOCKED" ? <Button asChild size="sm" variant="outline"><Link href={`/hr/payroll/${p.id}`}>View snapshot</Link></Button> : <span className="text-xs text-muted-foreground">Open</span>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
