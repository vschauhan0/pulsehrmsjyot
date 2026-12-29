import { handler, ok } from "@/lib/api";
import { listPayrollPeriods } from "@/services/payroll.service";

export const GET = handler(async () => ok(await listPayrollPeriods()), { roles: ["HR_ADMIN"] });
