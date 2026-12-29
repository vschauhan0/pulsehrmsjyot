import { z } from "zod";
import { handler, parseQuery } from "@/lib/api";
import { buildCsv, REPORT_TYPES } from "@/services/report.service";
import { writeAudit } from "@/services/audit.service";

const q = z.object({
  type: z.enum(REPORT_TYPES),
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2000).max(2100),
});

/** CSV export. Data is always scoped to the caller's role and department. */
export const GET = handler(async ({ req, user, meta }) => {
  const query = parseQuery(req, q);
  const { filename, csv } = await buildCsv(user, query.type, query.year, query.month);
  await writeAudit({ actorId: user.id, action: "REPORT_EXPORTED", entityType: "Report", entityId: query.type, newValue: query, meta });
  return new Response("\uFEFF" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
});
