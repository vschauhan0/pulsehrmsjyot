"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, Pencil, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, NativeSelect } from "@/components/shared/form-controls";
import { api } from "@/lib/client-api";

const base = {
  employeeCode: z.string().trim().min(2, "Employee ID must be at least 2 characters").max(20).regex(/^[A-Za-z0-9-]+$/, "Letters, digits and dashes only"),
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
  email: z.string().trim().email("Enter a valid email address").max(255),
  role: z.enum(["EMPLOYEE", "MANAGER", "HR_ADMIN"]),
  departmentId: z.string(),
  designation: z.string().trim().max(120),
  managerId: z.string(),
};
const password = z.string().min(8, "At least 8 characters").max(72).regex(/[A-Z]/, "Needs an uppercase letter").regex(/[a-z]/, "Needs a lowercase letter").regex(/[0-9]/, "Needs a number");

const createSchema = z.object({ ...base, password }).refine((v) => v.role === "HR_ADMIN" || v.departmentId, { message: "Select a department", path: ["departmentId"] });
const editSchema = z.object({ ...base, password: z.string().optional() }).refine((v) => v.role === "HR_ADMIN" || v.departmentId, { message: "Select a department", path: ["departmentId"] });
type Values = z.infer<typeof createSchema>;

export interface EmployeeFormData {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  role: "EMPLOYEE" | "MANAGER" | "HR_ADMIN";
  departmentId: string | null;
  designation: string | null;
  managerId: string | null;
}

export function EmployeeFormDialog({ employee, departments, managers }: {
  employee?: EmployeeFormData;
  departments: { id: string; name: string; status: string }[];
  managers: { id: string; name: string; employeeCode: string; departmentId: string | null }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isEdit = Boolean(employee);
  const form = useForm<Values>({
    resolver: zodResolver(isEdit ? (editSchema as unknown as typeof createSchema) : createSchema),
    defaultValues: {
      employeeCode: employee?.employeeCode ?? "",
      name: employee?.name ?? "",
      email: employee?.email ?? "",
      role: employee?.role ?? "EMPLOYEE",
      departmentId: employee?.departmentId ?? "",
      designation: employee?.designation ?? "",
      managerId: employee?.managerId ?? "",
      password: "",
    },
  });
  const { register, handleSubmit, formState, watch, reset } = form;
  const role = watch("role");
  const dept = watch("departmentId");
  const managerOptions = managers.filter((m) => m.id !== employee?.id && (!dept || m.departmentId === dept));

  const onSubmit = async (v: Values) => {
    setError(null);
    const payload = {
      employeeCode: v.employeeCode,
      name: v.name,
      email: v.email,
      role: v.role,
      departmentId: v.departmentId || null,
      designation: v.designation || null,
      managerId: v.role === "EMPLOYEE" ? v.managerId || null : null,
      ...(isEdit ? {} : { password: v.password }),
    };
    try {
      if (isEdit) await api(`/api/employees/${employee!.id}`, { method: "PUT", body: payload });
      else await api("/api/employees", { method: "POST", body: payload });
      toast.success(isEdit ? "Employee updated" : "Employee created", { description: `${v.name} (${v.employeeCode.toUpperCase()})` });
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
        {isEdit ? (
          <Button size="sm" variant="outline"><Pencil className="size-3.5" /> Edit</Button>
        ) : (
          <Button size="sm"><UserPlus className="size-4" /> Add employee</Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit employee" : "Add employee"}</DialogTitle>
          <DialogDescription>{isEdit ? "Update profile, role, department and reporting line." : "Create a user account. Share the initial password securely with the employee."}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Employee ID" htmlFor="ec" error={e.employeeCode?.message}><Input id="ec" placeholder="EMP013" {...register("employeeCode")} aria-invalid={!!e.employeeCode} /></Field>
            <Field label="Full name" htmlFor="nm" error={e.name?.message}><Input id="nm" {...register("name")} aria-invalid={!!e.name} /></Field>
            <Field label="Email" htmlFor="em" error={e.email?.message} className="sm:col-span-2"><Input id="em" type="email" {...register("email")} aria-invalid={!!e.email} /></Field>
            <Field label="Role" htmlFor="rl" error={e.role?.message}>
              <NativeSelect id="rl" {...register("role")}>
                <option value="EMPLOYEE">Employee</option>
                <option value="MANAGER">Manager</option>
                <option value="HR_ADMIN">HR Admin</option>
              </NativeSelect>
            </Field>
            <Field label="Designation" htmlFor="ds" error={e.designation?.message}><Input id="ds" {...register("designation")} /></Field>
            <Field label="Department" htmlFor="dp" error={e.departmentId?.message}>
              <NativeSelect id="dp" {...register("departmentId")} aria-invalid={!!e.departmentId}>
                <option value="">{role === "HR_ADMIN" ? "None" : "Select department…"}</option>
                {departments.filter((d) => d.status === "ACTIVE" || d.id === employee?.departmentId).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </NativeSelect>
            </Field>
            {role === "EMPLOYEE" && (
              <Field label="Reporting manager" htmlFor="mg" hint="Defaults to the department manager">
                <NativeSelect id="mg" {...register("managerId")}>
                  <option value="">Department manager</option>
                  {managerOptions.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.employeeCode})</option>)}
                </NativeSelect>
              </Field>
            )}
            {!isEdit && (
              <Field label="Initial password" htmlFor="pw" error={e.password?.message} hint="8+ chars with upper, lower and a number" className="sm:col-span-2">
                <Input id="pw" type="password" autoComplete="new-password" {...register("password")} aria-invalid={!!e.password} />
              </Field>
            )}
          </div>
          {role === "MANAGER" && <p className="text-xs text-muted-foreground">To make this person the department’s manager, assign them on the Departments page.</p>}
          {error && <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={formState.isSubmitting}>{formState.isSubmitting && <Loader2 className="size-4 animate-spin" />} {isEdit ? "Save changes" : "Create employee"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
