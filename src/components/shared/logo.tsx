import { Activity } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
        <Activity className="size-4.5" strokeWidth={2.5} />
      </div>
      {!compact && (
        <span className="text-[1.05rem] font-semibold tracking-tight">
          Pulse<span className="text-primary">HR</span>
        </span>
      )}
    </div>
  );
}
