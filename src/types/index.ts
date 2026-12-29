import type { Role } from "@prisma/client";

/** The authenticated principal passed to every service call for authorization. */
export interface Actor {
  id: string;
  role: Role;
  departmentId: string | null;
  name: string;
  employeeCode: string;
}

export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export type ApiSuccess<T> = { success: true; data: T; meta?: Record<string, unknown> };
export type ApiFailure = { success: false; error: { code: string; message: string; details?: unknown } };
export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;
