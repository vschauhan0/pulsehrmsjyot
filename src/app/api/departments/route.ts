import { handler, ok, parseBody } from "@/lib/api";
import { departmentSchema } from "@/lib/validation/schemas";
import { createDepartment, listDepartments } from "@/services/department.service";

export const GET = handler(async () => ok(await listDepartments()), { roles: ["HR_ADMIN", "MANAGER"] });

export const POST = handler(
  async ({ req, user, meta }) => {
    const body = await parseBody(req, departmentSchema);
    return ok(await createDepartment(user, body, meta), { status: 201 });
  },
  { roles: ["HR_ADMIN"] },
);
