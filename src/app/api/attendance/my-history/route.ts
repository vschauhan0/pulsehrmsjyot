import { handler, ok, parseQuery } from "@/lib/api";
import { attendanceQuery } from "@/lib/validation/schemas";
import { resolveRange } from "@/lib/range";
import { listDayRows } from "@/services/attendance.service";

export const GET = handler(
  async ({ req, user }) => {
    const q = parseQuery(req, attendanceQuery);
    const range = resolveRange(q);
    // employeeId / department filters are ignored: the scope is always the caller.
    const result = await listDayRows(user, { ...range, status: q.status, page: q.page, pageSize: q.pageSize });
    return ok(result.rows, { meta: { total: result.total, page: result.page, pageSize: result.pageSize, ...range } });
  },
  { roles: ["EMPLOYEE"] },
);
