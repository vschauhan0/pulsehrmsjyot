import { handler, ok, parseQuery } from "@/lib/api";
import { z } from "zod";
import { currentBusinessMonth } from "@/lib/time";
import { myMonthSummary } from "@/services/attendance.service";

const q = z.object({
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

export const GET = handler(
  async ({ req, user }) => {
    const query = parseQuery(req, q);
    const cur = currentBusinessMonth();
    return ok(await myMonthSummary(user, query.year ?? cur.year, query.month ?? cur.month));
  },
  { roles: ["EMPLOYEE"] },
);
