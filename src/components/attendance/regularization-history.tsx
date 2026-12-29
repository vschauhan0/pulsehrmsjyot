import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatDate, formatDateTime, formatTime } from "@/lib/time";
import { ClipboardCheck } from "lucide-react";

export interface RegularizationRow {
  id: string;
  attendanceDate: string;
  originalPunchIn: Date;
  originalPunchOut: Date | null;
  originalStatus: string;
  correctedPunchIn: Date;
  correctedPunchOut: Date;
  reason: string;
  remark: string;
  createdAt: Date;
  employee: { name: string; employeeCode: string; department: { name: string } | null };
  manager: { name: string; employeeCode: string; role: string };
}

export function RegularizationHistory({ rows, showDepartment = false }: { rows: RegularizationRow[]; showDepartment?: boolean }) {
  if (!rows.length) return <EmptyState icon={ClipboardCheck} title="No regularizations yet" description="Corrections made to incomplete or flagged attendance will appear here." />;
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Employee</TableHead>
            {showDepartment && <TableHead>Department</TableHead>}
            <TableHead>Attendance Date</TableHead>
            <TableHead>Original</TableHead>
            <TableHead>Corrected</TableHead>
            <TableHead>Reason &amp; Remark</TableHead>
            <TableHead className="pr-4">Regularized By</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id} className="align-top">
              <TableCell className="pl-4"><p className="font-medium">{r.employee.name}</p><p className="font-mono text-xs text-muted-foreground">{r.employee.employeeCode}</p></TableCell>
              {showDepartment && <TableCell className="text-muted-foreground">{r.employee.department?.name ?? "—"}</TableCell>}
              <TableCell className="whitespace-nowrap">{formatDate(r.attendanceDate)}</TableCell>
              <TableCell className="whitespace-nowrap tabular-nums">
                <span className="text-muted-foreground">{formatTime(r.originalPunchIn)} → {r.originalPunchOut ? formatTime(r.originalPunchOut) : "missing"}</span>
                <div className="mt-1"><StatusBadge status={r.originalStatus} /></div>
              </TableCell>
              <TableCell className="whitespace-nowrap font-medium tabular-nums">{formatTime(r.correctedPunchIn)} → {formatTime(r.correctedPunchOut)}</TableCell>
              <TableCell className="max-w-sm whitespace-normal"><p className="font-medium">{r.reason}</p><p className="text-xs text-muted-foreground">{r.remark}</p></TableCell>
              <TableCell className="pr-4 whitespace-nowrap"><p>{r.manager.name}</p><p className="text-xs text-muted-foreground">{formatDateTime(r.createdAt)}</p></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
