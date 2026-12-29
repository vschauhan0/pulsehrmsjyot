/**
 * PulseHR – audited administrative recovery procedure (outside the normal application workflow).
 *
 * Locked payroll periods cannot be modified through the application or by ordinary SQL:
 * a database trigger rejects every write. In an exceptional, approved case (e.g. a legal
 * correction), a database administrator can run this script. It:
 *   1. requires an approval/ticket reference and an operator identifier,
 *   2. enables the bypass only for its own transaction (SET LOCAL pulsehr.recovery_mode = 'on'),
 *   3. writes an ADMIN_RECOVERY_CORRECTION audit entry with the before/after values.
 * The locked payroll snapshot is NOT changed – it remains the record of what was locked;
 * the correction must be handled as a payroll adjustment in the next period.
 *
 * Usage:
 *   npx tsx scripts/admin-recovery.ts --session <uuid> --in 2026-11-13T09:00 --out 2026-11-13T18:00 \
 *     --ticket CHG-1234 --operator "dba@company" --reason "Approved correction"
 */
import { PrismaClient } from "@prisma/client";
import { zonedInputToUtc } from "../src/lib/time";

function arg(name: string): string {
  const i = process.argv.indexOf(`--${name}`);
  const v = i >= 0 ? process.argv[i + 1] : undefined;
  if (!v) {
    console.error(`Missing --${name}`);
    process.exit(1);
  }
  return v;
}

async function main() {
  const sessionId = arg("session");
  const punchIn = zonedInputToUtc(arg("in"));
  const punchOut = zonedInputToUtc(arg("out"));
  const ticket = arg("ticket");
  const operator = arg("operator");
  const reason = arg("reason");
  if (punchOut <= punchIn) throw new Error("--out must be after --in");

  const prisma = new PrismaClient();
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL pulsehr.recovery_mode = 'on'`);
      const before = await tx.attendanceSession.findUniqueOrThrow({ where: { id: sessionId } });
      const after = await tx.attendanceSession.update({
        where: { id: sessionId },
        data: { punchIn, punchOut, status: "REGULARIZED", reviewFlag: null },
      });
      await tx.auditLog.create({
        data: {
          actorId: null,
          action: "ADMIN_RECOVERY_CORRECTION",
          entityType: "AttendanceSession",
          entityId: sessionId,
          oldValue: { punchIn: before.punchIn.toISOString(), punchOut: before.punchOut?.toISOString() ?? null, status: before.status },
          newValue: { punchIn: after.punchIn.toISOString(), punchOut: after.punchOut?.toISOString() ?? null, status: after.status, ticket, operator, reason },
          ipAddress: "admin-recovery-script",
        },
      });
    });
    console.log(`Session ${sessionId} corrected under ticket ${ticket}. Audit entry written.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
