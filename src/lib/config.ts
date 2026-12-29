/**
 * Central business configuration. Every attendance calculation on the server uses
 * these values so that results are consistent regardless of the client's clock or
 * timezone.
 */
export const config = {
  /** IANA timezone in which attendance dates are defined and times are displayed. */
  timezone: process.env.APP_TIMEZONE || process.env.NEXT_PUBLIC_APP_TIMEZONE || "Asia/Kolkata",
  /** An OPEN session older than this is treated as a missed punch-out (INCOMPLETE). */
  maxSessionHours: 16,
  /** Completed sessions longer than this are flagged LONG_SESSION for manager review. */
  longSessionHours: 12,
  /** Login session lifetime without "remember me". */
  sessionTtlHours: 12,
  /** Login session lifetime with "remember me". */
  rememberMeDays: 30,
  /** Failed login attempts allowed per identifier within the window. */
  loginMaxAttempts: 5,
  loginWindowMinutes: 15,
  sessionCookieName: "pulsehr_session",
} as const;

export const MAX_SESSION_MS = config.maxSessionHours * 60 * 60 * 1000;
export const LONG_SESSION_MS = config.longSessionHours * 60 * 60 * 1000;
