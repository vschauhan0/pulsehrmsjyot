import { z } from "zod";
import { handler, ok, parseBody, parseQuery } from "@/lib/api";
import { dateString, paginationSchema, regularizationSchema, uuid } from "@/lib/validation/schemas";
import { listRegularizations, regularizeSession } from "@/services/regularization.service";

const listQuery = z.object({
  from: dateString.optional(),
  to: dateString.optional(),
  employeeId: uuid.optional(),
  q: z.string().max(100).optional(),
  ...paginationSchema,
});

export const GET = handler(
  async ({ req, user }) => {
    const q = parseQuery(req, listQuery);
    const result = await listRegularizations(user, q);
    return ok(result.rows, { meta: { total: result.total, page: result.page, pageSize: result.pageSize } });
  },
  { roles: ["MANAGER", "HR_ADMIN"] },
);

/** Managers regularize their own department; HR administrators may regularize any department. */
export const POST = handler(
  async ({ req, user, meta }) => {
    const body = await parseBody(req, regularizationSchema);
    return ok(await regularizeSession(user, body, meta), { status: 201 });
  },
  { roles: ["MANAGER", "HR_ADMIN"] },
);
