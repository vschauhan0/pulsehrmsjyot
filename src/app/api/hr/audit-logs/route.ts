import { handler, ok, parseQuery } from "@/lib/api";
import { auditQuery } from "@/lib/validation/schemas";
import { listAuditLogs } from "@/services/audit.service";

export const GET = handler(
  async ({ req, user }) => {
    const result = await listAuditLogs(user, parseQuery(req, auditQuery));
    return ok(result.rows, { meta: { total: result.total, page: result.page, pageSize: result.pageSize } });
  },
  { roles: ["HR_ADMIN"] },
);
