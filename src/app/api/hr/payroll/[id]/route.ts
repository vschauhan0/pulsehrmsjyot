import { handler, ok } from "@/lib/api";
import { uuid } from "@/lib/validation/schemas";
import { getPayrollPeriod } from "@/services/payroll.service";

export const GET = handler(async ({ params }) => ok(await getPayrollPeriod(uuid.parse(params.id))), { roles: ["HR_ADMIN"] });
