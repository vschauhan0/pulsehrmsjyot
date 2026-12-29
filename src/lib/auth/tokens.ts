import { createHmac, randomBytes } from "node:crypto";

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Only an HMAC of the token is stored, so a database leak does not expose live sessions. */
export function hashSessionToken(token: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET must be set and at least 32 characters long");
  }
  return createHmac("sha256", secret).update(token).digest("hex");
}
