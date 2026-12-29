"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, FileSpreadsheet, Loader2, Lock, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { FilterField, NativeSelect } from "@/components/shared/form-controls";
import { StatusBadge } from "@/components/shared/status-badge";
import { api } from "@/lib/client-api";
import { formatDateTime, formatMinutes, MONTH_NAMES, monthLabel } from "@/lib/time";

interface Row {
  employeeId: string; employeeCode: string; employeeName: string; departmentName: string | null;
  daysPresent: number; totalWorkedMinutes: number; incompleteDays: number; pendingReviewDays: number; regularizedDays: number; status: string;
}
interface Result {
  period: { id: string; year: number; month: number; status: string; label: string; lockedAt: string | null; locker: { name: string; employeeCode: string } | null };
  source: "LIVE" | "SNAPSHOT";
  rows: Row[];
  totals: { employees: number; daysPresent: number; totalWorkedMinutes: number; incompleteDays: number; pendingReviewDays: number; regularizedDays: number; employeesNeedingReview: number };
  canLock: boolean;
  reason: string | null;
}

export function PayrollGenerator({ departments, employees, defaultMonth, defaultYear, maxYear }: {
  departments: { id: string; name: string }[];
  employees: { id: string; name: string; employeeCode: string }[];
  defaultMonth: number;
  defaultYear: number;
  maxYear: number;
}) {
  const router = useRouter();
  const [month, setMonth] = useState(defaultMonth);
  const [year, setYear] = useState(defaultYear);
  const [departmentId, setDepartmentId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [loading, setLoading] = useState(false);
  const [locking, setLocking] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const filtered = Boolean(departmentId || employeeId);

  const generate = async (opts?: { quiet?: boolean; m?: number; y?: number; all?: boolean }) => {
    setLoading(true);
    setError(null);
    try {
      const r = await api<Result>("/api/hr/payroll/generate", {
        body: { month: opts?.m ?? month, year: opts?.y ?? year, departmentId: opts?.all ? null : departmentId || null, employeeId: opts?.all ? null : employeeId || null },
      });
      setResult(r);
      if (!opts?.quiet) toast.success(`Summary generated for ${r.period.label}`, { description: r.source === "SNAPSHOT" ? "Showing the immutable locked snapshot." : `${r.rows.length} employee(s) · live data` });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generation failed");
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const lock = async () => {
    if (!result) return;
    setLocking(true);
    try {
      const r = await api<{ snapshotRows: number; period: { label: string } }>(`/api/hr/payroll/${result.period.id}/lock`, { body: { confirm: true } });
      toast.success(`${r.period.label} locked`, { description: `${r.snapshotRows} employee snapshot(s) stored. Attendance for this period is now read-only.` });
      setConfirmOpen(false);
      await generate({ quiet: true, m: result.period.month, y: result.period.year, all: true });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Lock failed");
      setConfirmOpen(false);
    } finally {
      setLocking(false);
    }
  };

  const years: number[] = [];
  for (let y = maxYear; y >= maxYear - 3; y--) years.push(y);
  const deptEmployees = employees;
  const label = monthLabel(result?.period.year ?? year, result?.period.month ?? month);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4 shadow-xs">
        <FilterField label="Month">
          <NativeSelect value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </NativeSelect>
        </FilterField>
        <FilterField label="Year">
          <NativeSelect value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </NativeSelect>
        </FilterField>
        <FilterField label="Department (optional)">
          <NativeSelect value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
            <option value="">All departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </NativeSelect>
        </FilterField>
        <FilterField label="Employee (optional)">
          <NativeSelect value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
            <option value="">All employees</option>
            {deptEmployees.map((e) => <option key={e.id} value={e.id}>{e.employeeCode} · {e.name}</option>)}
          </NativeSelect>
        </FilterField>
        <Button onClick={() => generate()} disabled={loading} className="h-8">
          {loading ? <Loader2 className="size-4 animate-spin" /> : <FileSpreadsheet className="size-4" />} Generate Summary
        </Button>
      </div>

      {error && <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

      {result && (
        <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                Attendance summary · {result.period.label}
                <StatusBadge status={result.period.status} kind="period" />
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {result.source === "SNAPSHOT"
                  ? `Immutable snapshot locked by ${result.period.locker?.name ?? "—"} on ${formatDateTime(result.period.lockedAt)}`
                  : "Live data — values may still change until the period is locked."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild size="sm" variant="outline">
                <a href={`/api/reports/export?type=monthly&month=${result.period.month}&year=${result.period.year}`}><Download className="size-3.5" /> CSV</a>
              </Button>
              {result.period.status === "OPEN" && (
                <Button size="sm" variant="destructive" className="bg-slate-900 text-white hover:bg-slate-800" disabled={!result.canLock || locking} onClick={() => setConfirmOpen(true)} title={result.reason ?? undefined}>
                  <Lock className="size-3.5" /> Lock {result.period.label}
                </Button>
              )}
            </div>
          </div>

          {result.period.status === "OPEN" && !result.canLock && result.reason && (
            <p className="flex items-center gap-2 border-b bg-muted/40 px-4 py-2 text-xs text-muted-foreground"><AlertTriangle className="size-3.5" /> {result.reason}</p>
          )}
          {result.period.status === "OPEN" && result.canLock && filtered && (
            <p className="flex items-center gap-2 border-b bg-sky-50 px-4 py-2 text-xs text-sky-800"><AlertTriangle className="size-3.5" /> Filters only affect this preview. Locking always snapshots every employee in the organization.</p>
          )}
          {result.period.status === "OPEN" && (result.totals.incompleteDays > 0 || result.totals.pendingReviewDays > 0) && (
            <p className="flex items-center gap-2 border-b bg-amber-50 px-4 py-2 text-xs text-amber-900">
              <AlertTriangle className="size-3.5" /> {result.totals.incompleteDays} incomplete and {result.totals.pendingReviewDays} pending-review day(s) remain. Regularize them before locking — incomplete sessions are not counted as worked hours.
            </p>
          )}

          <div className="grid grid-cols-2 gap-px border-b bg-border sm:grid-cols-5">
            {[
              ["Employees", result.totals.employees],
              ["Days present", result.totals.daysPresent],
              ["Worked hours", formatMinutes(result.totals.totalWorkedMinutes)],
              ["Incomplete days", result.totals.incompleteDays],
              ["Regularized days", result.totals.regularizedDays],
            ].map(([k, v]) => (
              <div key={String(k)} className="bg-card px-4 py-3">
                <p className="text-xs text-muted-foreground">{k}</p>
                <p className="text-lg font-semibold tabular-nums">{v}</p>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="px-4 py-2.5 text-left font-medium">Employee ID</th>
                  <th className="px-2 py-2.5 text-left font-medium">Employee Name</th>
                  <th className="px-2 py-2.5 text-left font-medium">Department</th>
                  <th className="px-2 py-2.5 text-right font-medium">Days Present</th>
                  <th className="px-2 py-2.5 text-right font-medium">Worked Hours</th>
                  <th className="px-2 py-2.5 text-right font-medium">Incomplete</th>
                  <th className="px-2 py-2.5 text-right font-medium">Pending Review</th>
                  <th className="px-2 py-2.5 text-right font-medium">Regularized</th>
                  <th className="px-4 py-2.5 text-left font-medium">Attendance Status</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.length === 0 && (
                  <tr><td colSpan={9} className="px-4 py-10 text-center text-muted-foreground">No employees match this selection.</td></tr>
                )}
                {result.rows.map((r) => (
                  <tr key={r.employeeId} className="border-b last:border-0 hover:bg-muted/40">
                    <td className="px-4 py-2 font-mono text-xs">{r.employeeCode}</td>
                    <td className="px-2 py-2 font-medium">{r.employeeName}</td>
                    <td className="px-2 py-2 text-muted-foreground">{r.departmentName ?? "—"}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{r.daysPresent}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{formatMinutes(r.totalWorkedMinutes)}</td>
                    <td className={`px-2 py-2 text-right tabular-nums ${r.incompleteDays ? "font-semibold text-rose-700" : ""}`}>{r.incompleteDays}</td>
                    <td className={`px-2 py-2 text-right tabular-nums ${r.pendingReviewDays ? "font-semibold text-amber-700" : ""}`}>{r.pendingReviewDays}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{r.regularizedDays}</td>
                    <td className="px-4 py-2"><StatusBadge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={(o) => !locking && setConfirmOpen(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2"><Lock className="size-4" /> Lock payroll period</AlertDialogTitle>
            <AlertDialogDescription className="text-foreground/80">
              Are you sure you want to lock the attendance period for {label}? Once locked, attendance records for this period cannot be modified through the application.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {result && (result.totals.incompleteDays > 0 || result.totals.pendingReviewDays > 0) && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              {result.totals.incompleteDays} incomplete and {result.totals.pendingReviewDays} pending-review day(s) will be locked as they are.
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={locking}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); lock(); }} disabled={locking} className="bg-slate-900 hover:bg-slate-800">
              {locking && <Loader2 className="size-4 animate-spin" />} Lock period
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
