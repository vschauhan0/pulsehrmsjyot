import { handler, ok, parseBody, parseQuery } from "@/lib/api";
import { createEmployeeSchema, employeeListQuery } from "@/lib/validation/schemas";
import { createEmployee, listEmployees } from "@/services/employee.service";

export const GET = handler(
  async ({ req, user }) => {
    const q = parseQuery(req, employeeListQuery);
    const result = await listEmployees(user, q);
    return ok(result.rows, { meta: { total: result.total, page: result.page, pageSize: result.pageSize } });
  },
  { roles: ["HR_ADMIN", "MANAGER"] },
);

export const POST = handler(
  async ({ req, user, meta }) => {
    const body = await parseBody(req, createEmployeeSchema);
    return ok(await createEmployee(user, body, meta), { status: 201 });
  },
  { roles: ["HR_ADMIN"] },
);
