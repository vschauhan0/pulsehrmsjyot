import { handler, ok, parseBody } from "@/lib/api";
import { payrollGenerateSchema } from "@/lib/validation/schemas";
import { generateSummary } from "@/services/payroll.service";

export const POST = handler(
  async ({ req, user, meta }) => ok(await generateSummary(user, await parseBody(req, payrollGenerateSchema), meta)),
  { roles: ["HR_ADMIN"] },
);
