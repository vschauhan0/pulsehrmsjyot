export type ErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "PERIOD_LOCKED"
  | "UNPROCESSABLE"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR";

const STATUS: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PERIOD_LOCKED: 423,
  UNPROCESSABLE: 422,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = STATUS[code];
    this.details = details;
  }
}

export const errors = {
  unauthorized: (m = "Authentication required") => new AppError("UNAUTHORIZED", m),
  forbidden: (m = "You do not have permission to perform this action") => new AppError("FORBIDDEN", m),
  notFound: (m = "Resource not found") => new AppError("NOT_FOUND", m),
  conflict: (m: string, d?: unknown) => new AppError("CONFLICT", m, d),
  locked: (m = "This payroll period is locked. Attendance cannot be modified.") =>
    new AppError("PERIOD_LOCKED", m),
  unprocessable: (m: string, d?: unknown) => new AppError("UNPROCESSABLE", m, d),
  badRequest: (m: string, d?: unknown) => new AppError("BAD_REQUEST", m, d),
};

/** Translate database-level failures (constraints, triggers) into AppErrors. */
export function fromDatabaseError(err: unknown): AppError | null {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes("PAYROLL_PERIOD_LOCKED")) return errors.locked();
  if (message.includes("PAYROLL_SNAPSHOT_IMMUTABLE"))
    return errors.conflict("Payroll snapshots are immutable");
  if (message.includes("attendance_sessions_one_open_per_employee"))
    return errors.conflict("You are already punched in.");
  const code = (err as { code?: string })?.code;
  if (code === "P2002") {
    const target = (err as { meta?: { target?: unknown } }).meta?.target;
    return errors.conflict(`A record with the same ${Array.isArray(target) ? target.join(", ") : "value"} already exists`);
  }
  if (code === "P2003") return errors.conflict("Operation violates a relationship constraint");
  if (code === "P2025") return errors.notFound();
  if (code === "P2034") return errors.conflict("The operation conflicted with a concurrent update. Please retry.");
  return null;
}
