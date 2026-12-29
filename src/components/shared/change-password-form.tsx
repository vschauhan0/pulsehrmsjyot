"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "./form-controls";
import { api } from "@/lib/client-api";

const schema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: z.string().min(8, "At least 8 characters").max(72).regex(/[A-Z]/, "Needs an uppercase letter").regex(/[a-z]/, "Needs a lowercase letter").regex(/[0-9]/, "Needs a number"),
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] });
type Values = z.infer<typeof schema>;

export function ChangePasswordForm() {
  const { register, handleSubmit, formState, reset, setError } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" } });
  const onSubmit = async (v: Values) => {
    try {
      await api("/api/auth/change-password", { body: v });
      toast.success("Password changed");
      reset();
    } catch (e) {
      setError("currentPassword", { message: e instanceof Error ? e.message : "Failed" });
    }
  };
  const e = formState.errors;
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="max-w-sm space-y-4" noValidate>
      <Field label="Current password" htmlFor="cp" error={e.currentPassword?.message}><Input id="cp" type="password" autoComplete="current-password" {...register("currentPassword")} aria-invalid={!!e.currentPassword} /></Field>
      <Field label="New password" htmlFor="np" error={e.newPassword?.message} hint="8+ characters with upper, lower and a number"><Input id="np" type="password" autoComplete="new-password" {...register("newPassword")} aria-invalid={!!e.newPassword} /></Field>
      <Field label="Confirm new password" htmlFor="cf" error={e.confirmPassword?.message}><Input id="cf" type="password" autoComplete="new-password" {...register("confirmPassword")} aria-invalid={!!e.confirmPassword} /></Field>
      <Button type="submit" disabled={formState.isSubmitting}>{formState.isSubmitting && <Loader2 className="size-4 animate-spin" />} Update password</Button>
    </form>
  );
}
