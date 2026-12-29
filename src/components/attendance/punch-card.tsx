"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LogIn, LogOut, Loader2, Lock, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/status-badge";
import { api } from "@/lib/client-api";
import { formatMinutes, formatTime } from "@/lib/time";

export interface PunchCardProps {
  date: string;
  dayStatus: string | null;
  workedMinutes: number;
  periodLocked: boolean;
  firstIn: string | null;
  lastOut: string | null;
  openSession: { id: string; punchIn: string; attendanceDate: string } | null;
  sessions: { id: string; punchIn: string; punchOut: string | null; status: string; reviewFlag: string | null }[];
}

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

export function PunchCard(props: PunchCardProps) {
  const router = useRouter();
  const [pending, setPending] = useState<"in" | "out" | null>(null);
  const [, startTransition] = useTransition();
  const punchedIn = Boolean(props.openSession);
  const now = useNow(punchedIn);
  const runningMinutes = props.openSession ? Math.max(0, Math.floor((now - new Date(props.openSession.punchIn).getTime()) / 60000)) : 0;

  const punch = async (kind: "in" | "out") => {
    setPending(kind);
    try {
      const res = await api<{ message: string; warning?: string }>(`/api/attendance/punch-${kind}`, { method: "POST" });
      toast.success(res.message, { description: kind === "in" ? "Have a productive day!" : "Session saved. Worked hours updated." });
      if (res.warning) toast.warning(res.warning);
      startTransition(() => router.refresh());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Punch failed");
      startTransition(() => router.refresh());
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="rounded-xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
        <div>
          <h3 className="text-sm font-semibold">Today’s attendance</h3>
          <p className="text-xs text-muted-foreground">Times are recorded by the server, not your device.</p>
        </div>
        {props.dayStatus ? <StatusBadge status={props.dayStatus} /> : <StatusBadge status="NO_RECORDS" />}
      </div>

      <div className="grid gap-6 p-5 md:grid-cols-[1fr_auto] md:items-center">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <dt className="text-xs text-muted-foreground">Status</dt>
            <dd className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
              <span className={`size-2 rounded-full ${punchedIn ? "animate-pulse bg-emerald-500" : "bg-slate-300"}`} />
              {punchedIn ? "Punched IN" : "Punched OUT"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{punchedIn ? "Current IN" : "First IN"}</dt>
            <dd className="mt-1 text-sm font-semibold tabular-nums">{formatTime(props.openSession?.punchIn ?? props.firstIn)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Punch OUT</dt>
            <dd className="mt-1 text-sm font-semibold tabular-nums">{punchedIn ? "Pending" : formatTime(props.lastOut)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Worked today</dt>
            <dd className="mt-1 text-sm font-semibold tabular-nums">
              {formatMinutes(props.workedMinutes)}
              {punchedIn && <span className="ml-1 text-xs font-normal text-muted-foreground">+ {formatMinutes(runningMinutes)} running</span>}
            </dd>
          </div>
        </dl>

        <div className="flex gap-3 md:flex-col lg:flex-row">
          {props.periodLocked ? (
            <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-700">
              <Lock className="size-4" /> Payroll period locked — punching disabled
            </div>
          ) : (
            <>
              <Button size="lg" className="h-12 flex-1 px-6 text-base md:min-w-40" disabled={punchedIn || pending !== null} onClick={() => punch("in")}>
                {pending === "in" ? <Loader2 className="size-5 animate-spin" /> : <LogIn className="size-5" />} Punch IN
              </Button>
              <Button size="lg" variant="outline" className="h-12 flex-1 border-rose-200 px-6 text-base text-rose-700 hover:bg-rose-50 hover:text-rose-800 md:min-w-40" disabled={!punchedIn || pending !== null} onClick={() => punch("out")}>
                {pending === "out" ? <Loader2 className="size-5 animate-spin" /> : <LogOut className="size-5" />} Punch OUT
              </Button>
            </>
          )}
        </div>
      </div>

      {(props.sessions.length > 0 || props.openSession) && (
        <div className="border-t px-5 py-4">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Timer className="size-3.5" /> Sessions today</p>
          <ol className="flex flex-wrap gap-2">
            {props.openSession && props.openSession.attendanceDate !== props.date && (
              <li className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs text-sky-800">
                Overnight session from {props.openSession.attendanceDate}: {formatTime(props.openSession.punchIn)} → running
              </li>
            )}
            {props.sessions.map((s, i) => (
              <li key={s.id} className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-1.5 text-xs tabular-nums">
                <span className="font-medium text-muted-foreground">#{i + 1}</span>
                {formatTime(s.punchIn)} → {s.punchOut ? formatTime(s.punchOut) : s.status === "OPEN" ? "running" : "no OUT"}
                {s.status !== "COMPLETED" && s.status !== "OPEN" && <StatusBadge status={s.status} />}
                {s.reviewFlag && <StatusBadge status={s.reviewFlag} />}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
