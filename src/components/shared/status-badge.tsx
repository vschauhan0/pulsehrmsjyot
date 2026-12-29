import { cn } from "@/lib/utils";

const STYLES: Record<string, { label: string; cls: string }> = {
  // Day status
  COMPLETE: { label: "Complete", cls: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  INCOMPLETE: { label: "Incomplete", cls: "bg-rose-50 text-rose-700 ring-rose-600/20" },
  PENDING_REVIEW: { label: "Pending Review", cls: "bg-amber-50 text-amber-800 ring-amber-600/25" },
  REGULARIZED: { label: "Regularized", cls: "bg-violet-50 text-violet-700 ring-violet-600/20" },
  IN_PROGRESS: { label: "In Progress", cls: "bg-sky-50 text-sky-700 ring-sky-600/20" },
  // Session status
  OPEN: { label: "Open", cls: "bg-sky-50 text-sky-700 ring-sky-600/20" },
  COMPLETED: { label: "Completed", cls: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  // Month status
  NEEDS_REVIEW: { label: "Needs Review", cls: "bg-amber-50 text-amber-800 ring-amber-600/25" },
  NO_RECORDS: { label: "No Records", cls: "bg-slate-50 text-slate-600 ring-slate-500/20" },
  // Payroll / record
  LOCKED: { label: "Locked", cls: "bg-slate-900 text-white ring-slate-900" },
  ACTIVE: { label: "Active", cls: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  INACTIVE: { label: "Inactive", cls: "bg-slate-100 text-slate-600 ring-slate-500/20" },
  // Review flags
  MISSING_OUT: { label: "Missing OUT", cls: "bg-rose-50 text-rose-700 ring-rose-600/20" },
  LONG_SESSION: { label: "Long session", cls: "bg-amber-50 text-amber-800 ring-amber-600/25" },
  ACTIVE_NO_OUT: { label: "Punched in", cls: "bg-sky-50 text-sky-700 ring-sky-600/20" },
  // Roles
  EMPLOYEE: { label: "Employee", cls: "bg-slate-50 text-slate-700 ring-slate-500/20" },
  MANAGER: { label: "Manager", cls: "bg-indigo-50 text-indigo-700 ring-indigo-600/20" },
  HR_ADMIN: { label: "HR Admin", cls: "bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-600/20" },
};

/** Payroll period OPEN uses a different label from session OPEN. */
export function StatusBadge({ status, kind, className }: { status: string; kind?: "period"; className?: string }) {
  const s = kind === "period" && status === "OPEN"
    ? { label: "Open", cls: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" }
    : STYLES[status] ?? { label: status, cls: "bg-muted text-muted-foreground ring-border" };
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset", s.cls, className)}>
      {status === "LOCKED" && <svg viewBox="0 0 16 16" className="size-3" fill="currentColor" aria-hidden><path d="M5 7V5a3 3 0 1 1 6 0v2h.5A1.5 1.5 0 0 1 13 8.5v5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 13.5v-5A1.5 1.5 0 0 1 4.5 7H5Zm1.5 0h3V5a1.5 1.5 0 0 0-3 0v2Z" /></svg>}
      {s.label}
    </span>
  );
}
