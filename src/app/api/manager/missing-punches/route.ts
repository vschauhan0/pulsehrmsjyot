import { handler, ok } from "@/lib/api";
import { missingPunches } from "@/services/attendance.service";

export const GET = handler(async ({ user }) => ok(await missingPunches(user)), { roles: ["MANAGER", "HR_ADMIN"] });
