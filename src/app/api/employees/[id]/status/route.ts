import { handler, ok, parseBody } from "@/lib/api";
import { employeeStatusSchema, uuid } from "@/lib/validation/schemas";
import { setEmployeeStatus } from "@/services/employee.service";

export const PATCH = handler(
  async ({ req, user, params, meta }) => {
    const { status } = await parseBody(req, employeeStatusSchema);
    return ok(await setEmployeeStatus(user, uuid.parse(params.id), status, meta));
  },
  { roles: ["HR_ADMIN"] },
);
