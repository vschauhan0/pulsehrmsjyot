import { z } from "zod";
import { isDateString } from "@/lib/time";

/** Strip control characters and collapse surrounding whitespace. */
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();

export const text = (min: number, max: number, label: string) =>
  z
    .string({ message: `${label} is required` })
    .transform(clean)
    .pipe(
      z
        .string()
        .min(min, min <= 1 ? `${label} is required` : `${label} must be at least ${min} characters`)
        .max(max, `${label} must be at most ${max} characters`),
    );

export const optionalText = (max: number, label: string) =>
  z
    .string()
    .transform(clean)
    .pipe(z.string().max(max, `${label} must be at most ${max} characters`))
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

export const dateString = z
  .string()
  .refine((s) => isDateString(s), "Date must be in YYYY-MM-DD format");

export const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Time must be in YYYY-MM-DDTHH:mm format");

export const uuid = z.string().uuid("Invalid identifier");

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password must be at most 72 characters")
  .regex(/[A-Z]/, "Password must contain an uppercase letter")
  .regex(/[a-z]/, "Password must contain a lowercase letter")
  .regex(/[0-9]/, "Password must contain a number");

// ---------- Auth ----------
export const loginSchema = z.object({
  identifier: text(1, 255, "Email or Employee ID"),
  password: z.string().min(1, "Password is required").max(200),
  remember: z.boolean().optional().default(false),
});
export type LoginInput = z.input<typeof loginSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

// ---------- Departments ----------
export const departmentSchema = z.object({
  code: text(2, 20, "Department ID")
    .transform((s) => s.toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9-]+$/, "Department ID may contain letters, digits and dashes")),
  name: text(2, 120, "Department name"),
  description: optionalText(500, "Description"),
  managerId: uuid.optional().nullable().or(z.literal("").transform(() => null)),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
});
export type DepartmentInput = z.input<typeof departmentSchema>;

// ---------- Employees ----------
const employeeBase = {
  employeeCode: text(2, 20, "Employee ID")
    .transform((s) => s.toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9-]+$/, "Employee ID may contain letters, digits and dashes")),
  name: text(2, 120, "Name"),
  email: text(3, 255, "Email")
    .transform((s) => s.toLowerCase())
    .pipe(z.string().email("Enter a valid email address")),
  role: z.enum(["EMPLOYEE", "MANAGER", "HR_ADMIN"]),
  departmentId: uuid.optional().nullable().or(z.literal("").transform(() => null)),
  designation: optionalText(120, "Designation"),
  managerId: uuid.optional().nullable().or(z.literal("").transform(() => null)),
};

export const createEmployeeSchema = z.object({ ...employeeBase, password: passwordSchema });
export const updateEmployeeSchema = z.object(employeeBase);
export type CreateEmployeeInput = z.input<typeof createEmployeeSchema>;

export const employeeStatusSchema = z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) });

export const paginationSchema = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};

export const employeeListQuery = z.object({
  q: z.string().max(100).optional(),
  departmentId: uuid.optional(),
  role: z.enum(["EMPLOYEE", "MANAGER", "HR_ADMIN"]).optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  ...paginationSchema,
});

// ---------- Attendance ----------
export const dayStatusEnum = z.enum(["IN_PROGRESS", "INCOMPLETE", "PENDING_REVIEW", "REGULARIZED", "COMPLETE"]);

export const attendanceQuery = z
  .object({
    from: dateString.optional(),
    to: dateString.optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
    year: z.coerce.number().int().min(2000).max(2100).optional(),
    status: dayStatusEnum.optional(),
    employeeId: uuid.optional(),
    departmentId: uuid.optional(),
    q: z.string().max(100).optional(),
    ...paginationSchema,
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, { message: "'From' must be before 'To'", path: ["to"] });

export const monthQuery = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2000).max(2100),
  departmentId: uuid.optional(),
  employeeId: uuid.optional(),
});

export const dayDetailQuery = z.object({ employeeId: uuid, date: dateString });

// ---------- Regularization ----------
export const REGULARIZATION_REASONS = [
  "Forgot to punch out",
  "Forgot to punch in",
  "System / device issue",
  "Client visit / on-site work",
  "Incorrect punch time",
  "Long session verified",
  "Other",
] as const;

export const regularizationSchema = z
  .object({
    sessionId: uuid,
    correctedPunchIn: localDateTime,
    correctedPunchOut: localDateTime,
    reason: text(3, 200, "Reason"),
    remark: text(10, 1000, "Remark"),
  })
  .refine((v) => v.correctedPunchOut > v.correctedPunchIn, {
    message: "Corrected OUT must be after corrected IN",
    path: ["correctedPunchOut"],
  });
export type RegularizationInput = z.input<typeof regularizationSchema>;

// ---------- Payroll ----------
export const payrollGenerateSchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2000).max(2100),
  departmentId: uuid.optional().nullable().or(z.literal("").transform(() => null)),
  employeeId: uuid.optional().nullable().or(z.literal("").transform(() => null)),
});

export const payrollLockSchema = z.object({
  /** The user must type/confirm the period; guards against locking the wrong month. */
  confirm: z.literal(true, { message: "Lock must be explicitly confirmed" }),
});

// ---------- Audit ----------
export const auditQuery = z.object({
  action: z.string().max(60).optional(),
  entityType: z.string().max(60).optional(),
  actorId: uuid.optional(),
  q: z.string().max(100).optional(),
  ...paginationSchema,
});
