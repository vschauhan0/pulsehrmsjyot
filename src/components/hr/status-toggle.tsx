"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Power } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { api } from "@/lib/client-api";

export function StatusToggle({ id, name, status, disabled }: { id: string; name: string; status: "ACTIVE" | "INACTIVE"; disabled?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const next = status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
  const run = async () => {
    setBusy(true);
    try {
      await api(`/api/employees/${id}/status`, { method: "PATCH", body: { status: next } });
      toast.success(`${name} ${next === "ACTIVE" ? "activated" : "deactivated"}`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(false);
    }
  };
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant={status === "ACTIVE" ? "ghost" : "outline"} disabled={disabled || busy} className={status === "ACTIVE" ? "text-rose-700 hover:text-rose-800" : ""}>
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Power className="size-3.5" />} {status === "ACTIVE" ? "Deactivate" : "Activate"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{status === "ACTIVE" ? `Deactivate ${name}?` : `Activate ${name}?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {status === "ACTIVE"
              ? "The user will be signed out immediately and can no longer log in or punch attendance. Their attendance history is kept and still appears in monthly summaries."
              : "The user will be able to sign in and record attendance again."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={run}>{status === "ACTIVE" ? "Deactivate" : "Activate"}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
