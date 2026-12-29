import { handler, ok } from "@/lib/api";
import { punchOut } from "@/services/attendance.service";

export const POST = handler(async ({ user, meta }) => ok(await punchOut(user, meta)), { roles: ["EMPLOYEE"] });
