import { handler, ok, parseBody } from "@/lib/api";
import { updateEmployeeSchema, uuid } from "@/lib/validation/schemas";
import { getEmployee, updateEmployee } from "@/services/employee.service";

export const GET = handler(
  async ({ user, params }) => ok(await getEmployee(user, uuid.parse(params.id))),
  { roles: ["HR_ADMIN", "MANAGER"] },
);

export const PUT = handler(
  async ({ req, user, params, meta }) => {
    const body = await parseBody(req, updateEmployeeSchema);
    return ok(await updateEmployee(user, uuid.parse(params.id), body, meta));
  },
  { roles: ["HR_ADMIN"] },
);
