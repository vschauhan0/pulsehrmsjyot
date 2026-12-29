import { handler, ok } from "@/lib/api";
import { punchIn } from "@/services/attendance.service";

// The punch timestamp is always generated on the server; any client-supplied time is ignored.
export const POST = handler(
  async ({ user, meta }) => ok(await punchIn(user, meta), { status: 201 }),
  { roles: ["EMPLOYEE"] },
);
