import { handler, ok } from "@/lib/api";
import { notificationsFor } from "@/services/dashboard.service";

export const GET = handler(async ({ user }) => ok(await notificationsFor(user)));
