import { handler, ok, parseBody } from "@/lib/api";
import { payrollLockSchema, uuid } from "@/lib/validation/schemas";
import { lockPeriod } from "@/services/payroll.service";

export const POST = handler(
  async ({ req, user, params, meta }) => {
    await parseBody(req, payrollLockSchema);
    return ok(await lockPeriod(user, uuid.parse(params.id), meta));
  },
  { roles: ["HR_ADMIN"] },
);
