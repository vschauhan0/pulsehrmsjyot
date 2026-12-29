import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatDate, formatTime } from "@/lib/time";

export interface Issue {
  sessionId: string;
  date: string;
  punchIn: Date;
  issue: string;
  employee: { id: string; name: string; employeeCode: string; departmentName: string | null };
}

/** Missing punch / flagged session list with a link to the attendance page pre-filtered on that day. */
export function IssuesList({ issues, base }: { issues: Issue[]; base: string }) {
  if (issues.length === 0) {
    return (
      <div className="flex items-center gap-2 px-4 py-8 text-sm text-muted-foreground">
        <CheckCircle2 className="size-4 text-emerald-600" /> No missing punches or flagged sessions.
      </div>
    );
  }
  return (
    <ul className="divide-y">
      {issues.map((i) => (
        <li key={i.sessionId}>
          <Link href={`${base}?from=${i.date}&to=${i.date}&employeeId=${i.employee.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-muted/50">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{i.employee.name} <span className="font-mono text-xs font-normal text-muted-foreground">{i.employee.employeeCode}</span></p>
              <p className="text-xs text-muted-foreground">{formatDate(i.date)} · IN {formatTime(i.punchIn)}</p>
            </div>
            <StatusBadge status={i.issue} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
