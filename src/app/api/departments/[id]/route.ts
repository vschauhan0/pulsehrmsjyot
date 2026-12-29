import { handler, ok, parseBody } from "@/lib/api";
import { departmentSchema, uuid } from "@/lib/validation/schemas";
import { deleteDepartment, updateDepartment } from "@/services/department.service";

export const PUT = handler(
  async ({ req, user, params, meta }) => {
    const body = await parseBody(req, departmentSchema);
    return ok(await updateDepartment(user, uuid.parse(params.id), body, meta));
  },
  { roles: ["HR_ADMIN"] },
);

export const DELETE = handler(
  async ({ user, params, meta }) => ok(await deleteDepartment(user, uuid.parse(params.id), meta)),
  { roles: ["HR_ADMIN"] },
);
