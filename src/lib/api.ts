import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import type { Role } from "@prisma/client";
import { AppError, errors, fromDatabaseError } from "./errors";
import { getRequestMeta, requireApiUser, type CurrentUser } from "./auth/session";
import type { RequestMeta } from "@/types";

type RouteContext = { params: Promise<Record<string, string>> };

interface HandlerArgs {
  req: NextRequest;
  user: CurrentUser;
  params: Record<string, string>;
  meta: RequestMeta;
}

interface Options {
  /** Roles allowed to call this endpoint. Omit to allow any authenticated user. */
  roles?: Role[];
  /** Set false for endpoints that do not need a logged-in user (login). */
  auth?: boolean;
}

export function ok<T>(data: T, init?: { status?: number; meta?: Record<string, unknown> }) {
  return NextResponse.json(
    { success: true, data, ...(init?.meta ? { meta: init.meta } : {}) },
    { status: init?.status ?? 200 },
  );
}

export function fail(err: AppError) {
  return NextResponse.json(
    { success: false, error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) } },
    { status: err.status },
  );
}

/** Reject cross-site state-changing requests (defence in depth on top of SameSite=Lax cookies). */
function assertSameOrigin(req: NextRequest) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  const origin = req.headers.get("origin");
  if (!origin) return; // non-browser clients
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    if (new URL(origin).host !== host) throw errors.forbidden("Cross-origin request rejected");
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw errors.forbidden("Invalid origin");
  }
}

export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (err instanceof ZodError) {
    return new AppError("VALIDATION_ERROR", err.issues[0]?.message ?? "Invalid input", {
      fields: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  const db = fromDatabaseError(err);
  if (db) return db;
  console.error("[api] unhandled error", err);
  return new AppError("INTERNAL_ERROR", "Something went wrong. Please try again.");
}

/** Wrap a route handler with authentication, role authorization and centralized error handling. */
export function handler(
  fn: (args: HandlerArgs) => Promise<Response>,
  options: Options = {},
) {
  return async (req: NextRequest, ctx: RouteContext) => {
    try {
      assertSameOrigin(req);
      const params = ctx?.params ? await ctx.params : {};
      const meta = await getRequestMeta();
      const user =
        options.auth === false ? (null as unknown as CurrentUser) : await requireApiUser(options.roles);
      return await fn({ req, user, params, meta });
    } catch (err) {
      return fail(toAppError(err));
    }
  };
}

export async function parseBody<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw errors.badRequest("Request body must be valid JSON");
  }
  return schema.parse(json);
}

export function parseQuery<T>(req: NextRequest, schema: ZodType<T>): T {
  const obj: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((v, k) => {
    if (v !== "") obj[k] = v;
  });
  return schema.parse(obj);
}
