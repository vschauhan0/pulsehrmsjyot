"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { AlertTriangle, History, Loader2, Lock, PencilLine, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/shared/status-badge";
import { Field, NativeSelect } from "@/components/shared/form-controls";
import { api } from "@/lib/client-api";
import { formatDate, formatDateTime, formatMinutes, formatTime, utcToZonedInput } from "@/lib/time";
import { REGULARIZATION_REASONS } from "@/lib/validation/schemas";

interface SessionDetail {
  id: string;
  punchIn: string;
  punchOut: string | null;
  status: "OPEN" | "COMPLETED" | "INCOMPLETE" | "REGULARIZED";
  reviewFlag: string | null;
  stale: boolean;
  regularizations: {
    id: string;
    originalPunchIn: string;
    originalPunchOut: string | null;
    correctedPunchIn: string;
    correctedPunchOut: string;
    reason: string;
    remark: string;
    createdAt: string;
    manager: { name: string; employeeCode: string };
  }[];
}

interface DayDetail {
  employee: { id: string; name: string; employeeCode: string; departmentName: string | null };
  date: string;
  summary: { workedMinutes: number; status: string };
  sessions: SessionDetail[];
  periodLocked: boolean;
}

const schema = z
  .object({
    sessionId: z.string().min(1, "Select the session to correct"),
    correctedPunchIn: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Enter the corrected IN time"),
    correctedPunchOut: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Enter the corrected OUT time"),
    reason: z.string().min(3, "Select a reason"),
    remark: z.string().trim().min(10, "Remark must be at least 10 characters").max(1000, "Remark must be at most 1000 characters"),
  })
  .refine((v) => v.correctedPunchOut > v.correctedPunchIn, { message: "Corrected OUT must be after corrected IN", path: ["correctedPunchOut"] });
type Values = z.infer<typeof schema>;

const isEligible = (s: SessionDetail) =>
  s.status === "INCOMPLETE" || (s.status === "OPEN" && s.stale) || (s.status === "COMPLETED" && !!s.reviewFlag);

export function RegularizeDialog({ employeeId, employeeName, employeeCode, date, locked, highlight }: {
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  date: string;
  locked: boolean;
  highlight: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<DayDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { sessionId: "", correctedPunchIn: "", correctedPunchOut: "", reason: "", remark: "" },
  });
  const { register, handleSubmit, formState, reset, watch, setValue } = form;

  const eligible = useMemo(() => detail?.sessions.filter(isEligible) ?? [], [detail]);

  const selectSession = (s: SessionDetail) => {
    setValue("sessionId", s.id, { shouldValidate: true });
    setValue("correctedPunchIn", utcToZonedInput(new Date(s.punchIn)));
    setValue("correctedPunchOut", s.punchOut ? utcToZonedInput(new Date(s.punchOut)) : `${date}T18:00`);
  };

  useEffect(() => {
    if (!open) return;
    setDetail(null);
    setLoadError(null);
    setSubmitError(null);
    reset();
    api<DayDetail>(`/api/attendance/day?employeeId=${employeeId}&date=${date}`)
      .then((d) => {
        setDetail(d);
        const first = d.sessions.find(isEligible);
        if (first) selectSession(first);
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Failed to load attendance"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const onSubmit = async (v: Values) => {
    setSubmitError(null);
    try {
      const res = await api<{ message: string }>("/api/manager/regularizations", { body: v });
      toast.success("Attendance regularized", { description: res.message });
      setOpen(false);
      router.refresh();
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "Regularization failed");
    }
  };

  const isLocked = locked || detail?.periodLocked;
  const selectedId = watch("sessionId");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant={highlight && !locked ? "default" : "outline"}>
          {highlight && !locked ? <PencilLine className="size-3.5" /> : <Eye className="size-3.5" />}
          {highlight && !locked ? "Regularize" : "View"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Attendance regularization</DialogTitle>
          <DialogDescription>
            {employeeName} · <span className="font-mono">{employeeCode}</span> · {formatDate(date)}
          </DialogDescription>
        </DialogHeader>

        {loadError && <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{loadError}</p>}
        {!detail && !loadError && (
          <div className="flex items-center justify-center py-10 text-sm text-muted-foreground"><Loader2 className="mr-2 size-4 animate-spin" /> Loading sessions…</div>
        )}

        {detail && (
          <div className="space-y-5">
            {isLocked && (
              <div className="flex items-start gap-2 rounded-lg border border-slate-300 bg-slate-50 p-3 text-sm text-slate-700">
                <Lock className="mt-0.5 size-4 shrink-0" />
                This date belongs to a locked payroll period. Attendance cannot be modified.
              </div>
            )}
            <div>
              <p className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Existing punch records</p>
              <div className="overflow-hidden rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-xs text-muted-foreground">
                    <tr>
                      <th className="w-10 px-3 py-2 text-left font-medium"></th>
                      <th className="px-3 py-2 text-left font-medium">IN</th>
                      <th className="px-3 py-2 text-left font-medium">OUT</th>
                      <th className="px-3 py-2 text-left font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.sessions.map((s) => {
                      const can = isEligible(s) && !isLocked;
                      return (
                        <tr key={s.id} className={`border-t ${selectedId === s.id ? "bg-accent/60" : ""}`}>
                          <td className="px-3 py-2">
                            {can && (
                              <input type="radio" name="session" aria-label="Select session" checked={selectedId === s.id} onChange={() => selectSession(s)} className="accent-[var(--primary)]" />
                            )}
                          </td>
                          <td className="px-3 py-2 tabular-nums">{formatDateTime(s.punchIn)}</td>
                          <td className="px-3 py-2 tabular-nums">{s.punchOut ? formatDateTime(s.punchOut) : <span className="text-rose-700">Missing</span>}</td>
                          <td className="px-3 py-2">
                            <div className="flex flex-wrap gap-1">
                              <StatusBadge status={s.stale ? "INCOMPLETE" : s.status} />
                              {s.reviewFlag && <StatusBadge status={s.reviewFlag} />}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">Counted worked time for the day: {formatMinutes(detail.summary.workedMinutes)}</p>
            </div>

            {detail.sessions.some((s) => s.regularizations.length > 0) && (
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase"><History className="size-3.5" /> Regularization history</p>
                <ul className="space-y-2">
                  {detail.sessions.flatMap((s) => s.regularizations).map((r) => (
                    <li key={r.id} className="rounded-lg border bg-muted/30 p-3 text-xs">
                      <p className="tabular-nums">
                        <span className="text-muted-foreground line-through">{formatTime(r.originalPunchIn)} → {r.originalPunchOut ? formatTime(r.originalPunchOut) : "missing"}</span>
                        <span className="mx-1.5">→</span>
                        <span className="font-medium">{formatTime(r.correctedPunchIn)} → {formatTime(r.correctedPunchOut)}</span>
                      </p>
                      <p className="mt-1"><span className="font-medium">{r.reason}</span> — {r.remark}</p>
                      <p className="mt-1 text-muted-foreground">by {r.manager.name} ({r.manager.employeeCode}) on {formatDateTime(r.createdAt)}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {!isLocked && eligible.length === 0 && (
              <p className="rounded-lg border bg-emerald-50/60 p-3 text-sm text-emerald-800">
                All sessions on this day are complete — nothing needs regularization.
              </p>
            )}

            {!isLocked && eligible.length > 0 && (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 border-t pt-4" noValidate>
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Corrected attendance</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Corrected IN" htmlFor="cin" error={formState.errors.correctedPunchIn?.message}>
                    <Input id="cin" type="datetime-local" {...register("correctedPunchIn")} aria-invalid={!!formState.errors.correctedPunchIn} />
                  </Field>
                  <Field label="Corrected OUT" htmlFor="cout" error={formState.errors.correctedPunchOut?.message}>
                    <Input id="cout" type="datetime-local" {...register("correctedPunchOut")} aria-invalid={!!formState.errors.correctedPunchOut} />
                  </Field>
                </div>
                <Field label="Reason for correction" htmlFor="reason" error={formState.errors.reason?.message}>
                  <NativeSelect id="reason" {...register("reason")} aria-invalid={!!formState.errors.reason}>
                    <option value="">Select a reason…</option>
                    {REGULARIZATION_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </NativeSelect>
                </Field>
                <Field label="Regularization remark" htmlFor="remark" error={formState.errors.remark?.message} hint="Mandatory. Recorded permanently in the audit trail.">
                  <Textarea id="remark" rows={3} placeholder="Explain how the corrected times were verified…" {...register("remark")} aria-invalid={!!formState.errors.remark} />
                </Field>
                {formState.errors.sessionId && <p className="text-xs text-destructive">{formState.errors.sessionId.message}</p>}
                {submitError && (
                  <p className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {submitError}
                  </p>
                )}
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={formState.isSubmitting}>
                    {formState.isSubmitting && <Loader2 className="size-4 animate-spin" />} Submit regularization
                  </Button>
                </DialogFooter>
              </form>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
