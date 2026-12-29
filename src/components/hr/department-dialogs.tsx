"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, NativeSelect } from "@/components/shared/form-controls";
import { api } from "@/lib/client-api";

const schema = z.object({
  code: z.string().trim().min(2, "At least 2 characters").max(20).regex(/^[A-Za-z0-9-]+$/, "Letters, digits and dashes only"),
  name: z.string().trim().min(2, "At least 2 characters").max(120),
  description: z.string().trim().max(500),
  managerId: z.string(),
  status: z.enum(["ACTIVE", "INACTIVE"]),
});
type Values = z.infer<typeof schema>;

export interface DepartmentData {
  id: string;
  code: string;
  name: string;
  description: string | null;
  managerId: string | null;
  status: "ACTIVE" | "INACTIVE";
}

export function DepartmentFormDialog({ department, managers }: { department?: DepartmentData; managers: { id: string; name: string; employeeCode: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isEdit = Boolean(department);
  const { register, handleSubmit, formState, reset } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      code: department?.code ?? "",
      name: department?.name ?? "",
      description: department?.description ?? "",
      managerId: department?.managerId ?? "",
      status: department?.status ?? "ACTIVE",
    },
  });
  const onSubmit = async (v: Values) => {
    setError(null);
    const body = { ...v, description: v.description || null, managerId: v.managerId || null };
    try {
      if (isEdit) await api(`/api/departments/${department!.id}`, { method: "PUT", body });
      else await api("/api/departments", { method: "POST", body });
      toast.success(isEdit ? "Department updated" : "Department created", { description: v.name });
      setOpen(false);
      if (!isEdit) reset();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    }
  };
  const e = formState.errors;
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <DialogTrigger asChild>
        {isEdit ? <Button size="sm" variant="outline"><Pencil className="size-3.5" /> Edit</Button> : <Button size="sm"><Plus className="size-4" /> Add department</Button>}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit department" : "Add department"}</DialogTitle>
          <DialogDescription>Assigning a manager moves that manager into this department.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Department ID" htmlFor="dc" error={e.code?.message}><Input id="dc" placeholder="FIN" {...register("code")} aria-invalid={!!e.code} /></Field>
            <Field label="Department name" htmlFor="dn" error={e.name?.message} className="sm:col-span-2"><Input id="dn" {...register("name")} aria-invalid={!!e.name} /></Field>
          </div>
          <Field label="Description" htmlFor="dd" error={e.description?.message}><Textarea id="dd" rows={2} {...register("description")} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Assigned manager" htmlFor="dm">
              <NativeSelect id="dm" {...register("managerId")}>
                <option value="">No manager</option>
                {managers.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.employeeCode})</option>)}
              </NativeSelect>
            </Field>
            <Field label="Status" htmlFor="dst">
              <NativeSelect id="dst" {...register("status")}>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </NativeSelect>
            </Field>
          </div>
          {error && <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={formState.isSubmitting}>{formState.isSubmitting && <Loader2 className="size-4 animate-spin" />} {isEdit ? "Save changes" : "Create department"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteDepartmentButton({ id, name, members }: { id: string; name: string; members: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await api(`/api/departments/${id}`, { method: "DELETE" });
      toast.success(`Department "${name}" deleted`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  };
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="ghost" className="text-rose-700 hover:text-rose-800" disabled={busy}>
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />} Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete “{name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            {members > 0
              ? `This department still has ${members} employee record(s). Deletion will be refused until they are reassigned to another department.`
              : "This department has no employees and will be permanently deleted."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={run}>Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
