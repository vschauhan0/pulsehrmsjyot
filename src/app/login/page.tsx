import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CalendarCheck, Lock, ShieldCheck } from "lucide-react";
import { getCurrentUser, homeFor } from "@/lib/auth/session";
import { Logo } from "@/components/shared/logo";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(homeFor(user.role));

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-10">
        <Logo />
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">
            <h1 className="text-2xl font-semibold tracking-tight">Sign in to PulseHR</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Use your work email or employee ID to continue.
            </p>
            <LoginForm />
            <div className="mt-8 rounded-lg border bg-muted/40 p-4 text-xs text-muted-foreground">
              <p className="mb-2 font-medium text-foreground">Demo accounts · password <code className="font-mono">PulseHR@123</code></p>
              <ul className="space-y-1 font-mono">
                <li>hr@pulsehr.demo <span className="text-muted-foreground/70">— HR Admin</span></li>
                <li>manager@pulsehr.demo <span className="text-muted-foreground/70">— Manager</span></li>
                <li>employee@pulsehr.demo <span className="text-muted-foreground/70">— Employee</span></li>
              </ul>
            </div>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">© {new Date().getFullYear()} PulseHR. Demo environment.</p>
      </div>
      <div className="relative hidden flex-col justify-center overflow-hidden border-l bg-[oklch(0.24_0.06_272)] p-12 text-white lg:flex">
        <div className="max-w-md">
          <p className="text-sm font-medium text-indigo-200">Attendance · Regularization · Payroll lock</p>
          <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-tight">
            Accurate attendance, closed out every month with confidence.
          </h2>
          <ul className="mt-10 space-y-6 text-sm text-indigo-100/90">
            <li className="flex gap-3">
              <CalendarCheck className="mt-0.5 size-5 shrink-0 text-indigo-300" />
              <span>Server-timestamped punches with multiple IN/OUT sessions per day.</span>
            </li>
            <li className="flex gap-3">
              <ShieldCheck className="mt-0.5 size-5 shrink-0 text-indigo-300" />
              <span>Department-scoped regularization with a complete audit trail.</span>
            </li>
            <li className="flex gap-3">
              <Lock className="mt-0.5 size-5 shrink-0 text-indigo-300" />
              <span>Immutable monthly payroll snapshots — locked periods can never be edited.</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
