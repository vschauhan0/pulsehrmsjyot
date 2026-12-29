import { handler, ok } from "@/lib/api";

export const GET = handler(async ({ user }) => ok(user));
