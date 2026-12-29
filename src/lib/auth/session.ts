import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { config } from "@/lib/config";
import { errors } from "@/lib/errors";
import type { Actor, RequestMeta } from "@/types";
import { generateSessionToken, hashSessionToken } from "./tokens";

const LAST_SEEN_UPDATE_MS = 5 * 60 * 1000;

export async function getRequestMeta(): Promise<RequestMeta> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for");
  return {
    ipAddress: (fwd ? fwd.split(",")[0].trim() : h.get("x-real-ip")) || null,
    userAgent: h.get("user-agent")?.slice(0, 300) || null,
  };
}

export async function createLoginSession(userId: string, remember: boolean, meta: RequestMeta) {
  const token = generateSessionToken();
  const ttlMs = remember ? config.rememberMeDays * 86400_000 : config.sessionTtlHours * 3600_000;
  const expiresAt = new Date(Date.now() + ttlMs);
  await prisma.authSession.create({
    data: {
      tokenHash: hashSessionToken(token),
      userId,
      expiresAt,
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
    },
  });
  const jar = await cookies();
  jar.set(config.sessionCookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    // Without "remember me" this is a browser-session cookie; the server-side expiry still applies.
    ...(remember ? { expires: expiresAt } : {}),
  });
}

export async function destroyLoginSession() {
  const jar = await cookies();
  const token = jar.get(config.sessionCookieName)?.value;
  if (token) {
    await prisma.authSession.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
  }
  jar.delete(config.sessionCookieName);
}

export interface CurrentUser extends Actor {
  email: string;
  designation: string | null;
  departmentName: string | null;
}

/** Resolve the logged-in user from the session cookie. Cached per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const jar = await cookies();
  const token = jar.get(config.sessionCookieName)?.value;
  if (!token) return null;
  const session = await prisma.authSession.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: { user: { include: { department: { select: { name: true } } } } },
  });
  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now() || session.user.status !== "ACTIVE") {
    await prisma.authSession.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  if (Date.now() - session.lastSeenAt.getTime() > LAST_SEEN_UPDATE_MS) {
    await prisma.authSession
      .update({ where: { id: session.id }, data: { lastSeenAt: new Date() } })
      .catch(() => undefined);
  }
  const u = session.user;
  return {
    id: u.id,
    role: u.role,
    departmentId: u.departmentId,
    name: u.name,
    employeeCode: u.employeeCode,
    email: u.email,
    designation: u.designation,
    departmentName: u.department?.name ?? null,
  };
});

/** For API route handlers: throws 401/403 AppErrors. */
export async function requireApiUser(roles?: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw errors.unauthorized();
  if (roles && !roles.includes(user.role)) throw errors.forbidden();
  return user;
}

/** For server components / pages: redirects instead of throwing. */
export async function requirePageUser(roles?: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (roles && !roles.includes(user.role)) redirect(homeFor(user.role));
  return user;
}

export function homeFor(role: Role): string {
  switch (role) {
    case "HR_ADMIN":
      return "/hr";
    case "MANAGER":
      return "/manager";
    default:
      return "/employee";
  }
}
