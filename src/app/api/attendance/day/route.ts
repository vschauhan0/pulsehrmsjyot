import { handler, ok, parseQuery } from "@/lib/api";
import { dayDetailQuery } from "@/lib/validation/schemas";
import { getDayDetail } from "@/services/attendance.service";

/** Session-level detail for one employee-day. Scoped: self / own department / all (HR). */
export const GET = handler(async ({ req, user }) => {
  const q = parseQuery(req, dayDetailQuery);
  return ok(await getDayDetail(user, q.employeeId, q.date));
});
