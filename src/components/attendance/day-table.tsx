import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDate, formatMinutes, formatTime } from "@/lib/time";
import type { DayRow } from "@/services/attendance.service";
import { RegularizeDialog } from "./regularize-dialog";
import { CalendarX } from "lucide-react";

/**
 * Day-level attendance table. With `showEmployee` it renders the manager / HR view
 * including the Regularize action for days that need it.
 */
export function DayTable({ rows, showEmployee = false, showDepartment = false, canRegularize = false, lockedMonths = [] }: {
  rows: DayRow[];
  showEmployee?: boolean;
  showDepartment?: boolean;
  canRegularize?: boolean;
  /** "YYYY-MM" strings of locked payroll months */
  lockedMonths?: string[];
}) {
  if (rows.length === 0) {
    return <EmptyState icon={CalendarX} title="No attendance records" description="No punches match the selected filters. Days without punches are not shown as absences." />;
  }
  const locked = new Set(lockedMonths);
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            {showEmployee && <TableHead className="pl-4">Employee ID</TableHead>}
            {showEmployee && <TableHead>Employee Name</TableHead>}
            {showDepartment && <TableHead>Department</TableHead>}
            <TableHead className={showEmployee ? "" : "pl-4"}>Date</TableHead>
            <TableHead>First IN</TableHead>
            <TableHead>Last OUT</TableHead>
            <TableHead className="text-right">Sessions</TableHead>
            <TableHead className="text-right">Worked Hours</TableHead>
            <TableHead>Status</TableHead>
            {showEmployee && <TableHead className="pr-4 text-right">Action</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => {
            const isLocked = locked.has(r.date.slice(0, 7));
            const needsAction = r.status === "INCOMPLETE" || r.status === "PENDING_REVIEW";
            return (
              <TableRow key={`${r.employee.id}-${r.date}`}>
                {showEmployee && <TableCell className="pl-4 font-mono text-xs">{r.employee.employeeCode}</TableCell>}
                {showEmployee && <TableCell className="font-medium">{r.employee.name}</TableCell>}
                {showDepartment && <TableCell className="text-muted-foreground">{r.employee.departmentName ?? "—"}</TableCell>}
                <TableCell className={showEmployee ? "whitespace-nowrap" : "pl-4 whitespace-nowrap"}>{formatDate(r.date)}</TableCell>
                <TableCell className="tabular-nums">{formatTime(r.firstIn)}</TableCell>
                <TableCell className="tabular-nums">{r.isActive ? <span className="text-sky-700">Running</span> : formatTime(r.lastOut)}</TableCell>
                <TableCell className="text-right tabular-nums">{r.totalSessions}</TableCell>
                <TableCell className="text-right font-medium tabular-nums">{formatMinutes(r.workedMinutes)}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={r.status} />
                    {isLocked && <StatusBadge status="LOCKED" />}
                  </div>
                </TableCell>
                {showEmployee && (
                  <TableCell className="pr-4 text-right">
                    {canRegularize ? (
                      <RegularizeDialog
                        employeeId={r.employee.id}
                        employeeName={r.employee.name}
                        employeeCode={r.employee.employeeCode}
                        date={r.date}
                        locked={isLocked}
                        highlight={needsAction}
                      />
                    ) : null}
                  </TableCell>
                )}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
