import { handler, ok } from "@/lib/api";
import { getToday } from "@/services/attendance.service";

export const GET = handler(async ({ user }) => ok(await getToday(user.id)), { roles: ["EMPLOYEE"] });
