import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { formatMinutes } from "@/lib/time";
import type { SummaryRow } from "@/services/payroll.service";

export function MonthlySummaryTable({ rows, showDepartment = true }: { rows: SummaryRow[]; showDepartment?: boolean }) {
  if (!rows.length) return <EmptyState title="No employees in scope" description="There are no employees matching this selection." />;
  const t = {
    present: rows.reduce((a, r) => a + r.daysPresent, 0),
    minutes: rows.reduce((a, r) => a + r.totalWorkedMinutes, 0),
    incomplete: rows.reduce((a, r) => a + r.incompleteDays, 0),
    pending: rows.reduce((a, r) => a + r.pendingReviewDays, 0),
    regularized: rows.reduce((a, r) => a + r.regularizedDays, 0),
  };
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Employee ID</TableHead>
            <TableHead>Employee Name</TableHead>
            {showDepartment && <TableHead>Department</TableHead>}
            <TableHead className="text-right">Days Present</TableHead>
            <TableHead className="text-right">Worked Hours</TableHead>
            <TableHead className="text-right">Incomplete Days</TableHead>
            <TableHead className="text-right">Pending Review</TableHead>
            <TableHead className="text-right">Regularized Days</TableHead>
            <TableHead className="pr-4">Attendance Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.employeeId}>
              <TableCell className="pl-4 font-mono text-xs">{r.employeeCode}</TableCell>
              <TableCell className="font-medium">{r.employeeName}</TableCell>
              {showDepartment && <TableCell className="text-muted-foreground">{r.departmentName ?? "—"}</TableCell>}
              <TableCell className="text-right tabular-nums">{r.daysPresent}</TableCell>
              <TableCell className="text-right tabular-nums">{formatMinutes(r.totalWorkedMinutes)}</TableCell>
              <TableCell className={`text-right tabular-nums ${r.incompleteDays ? "font-semibold text-rose-700" : ""}`}>{r.incompleteDays}</TableCell>
              <TableCell className={`text-right tabular-nums ${r.pendingReviewDays ? "font-semibold text-amber-700" : ""}`}>{r.pendingReviewDays}</TableCell>
              <TableCell className="text-right tabular-nums">{r.regularizedDays}</TableCell>
              <TableCell className="pr-4"><StatusBadge status={r.status} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell className="pl-4 font-semibold" colSpan={showDepartment ? 3 : 2}>Monthly totals · {rows.length} employees</TableCell>
            <TableCell className="text-right font-semibold tabular-nums">{t.present}</TableCell>
            <TableCell className="text-right font-semibold tabular-nums">{formatMinutes(t.minutes)}</TableCell>
            <TableCell className="text-right font-semibold tabular-nums">{t.incomplete}</TableCell>
            <TableCell className="text-right font-semibold tabular-nums">{t.pending}</TableCell>
            <TableCell className="text-right font-semibold tabular-nums">{t.regularized}</TableCell>
            <TableCell className="pr-4" />
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  );
}
