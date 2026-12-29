import { Lock, Unlock } from "lucide-react";
import { monthLabel, formatDateTime } from "@/lib/time";

export function PeriodBanner({ year, month, status, lockedAt }: { year: number; month: number; status: string; lockedAt?: Date | null }) {
  if (status === "LOCKED") {
    return (
      <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-800">
        <Lock className="size-4 shrink-0" />
        <span>
          Payroll period <strong>{monthLabel(year, month)}</strong> is <strong>locked</strong>
          {lockedAt ? ` (since ${formatDateTime(lockedAt)})` : ""}. Attendance for this month is read-only.
        </span>
      </div>
    );
  }
  return (
    <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-4 py-2.5 text-sm text-emerald-800">
      <Unlock className="size-4 shrink-0" />
      <span>Payroll period <strong>{monthLabel(year, month)}</strong> is open.</span>
    </div>
  );
}
