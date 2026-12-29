import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { dateToDb } from "@/lib/time";
import { punchIn, punchOut } from "@/services/attendance.service";
import { regularizeSession } from "@/services/regularization.service";
import { generateSummary, lockPeriod } from "@/services/payroll.service";
import { ist, resetDb, seedOrg } from "../helpers";

let org: Awaited<ReturnType<typeof seedOrg>>;
const NOW = ist("2026-07-05T10:00"); // June 2026 has ended
beforeEach(async () => {
  await resetDb();
  org = await seedOrg();
});

const code = async (p: Promise<unknown>) => {
  try { await p; return "OK"; } catch (e) { return e instanceof AppError ? e.code : String(e); }
};

async function work(actor: typeof org.emp1, date: string, inT: string, outT: string) {
  await punchIn(actor, {}, ist(`${date}T${inT}`));
  await punchOut(actor, {}, ist(`${date}T${outT}`));
}

describe("monthly summary and payroll lock", () => {
  it("calculates the monthly summary", async () => {
    await work(org.emp1, "2026-06-01", "09:00", "17:00");
    await work(org.emp1, "2026-06-02", "09:00", "13:00");
    await prisma.attendanceSession.create({ data: { employeeId: org.emp1.id, attendanceDate: dateToDb("2026-06-03"), punchIn: ist("2026-06-03T09:00"), status: "INCOMPLETE", reviewFlag: "MISSING_OUT" } });
    const r = await generateSummary(org.hr, { year: 2026, month: 6 }, {}, NOW);
    const e1 = r.rows.find((x) => x.employeeId === org.emp1.id)!;
    expect(e1.daysPresent).toBe(2);
    expect(e1.totalWorkedMinutes).toBe(720);
    expect(e1.incompleteDays).toBe(1);
    expect(e1.status).toBe("NEEDS_REVIEW");
    expect(r.rows.find((x) => x.employeeId === org.emp2.id)!.status).toBe("NO_RECORDS");
    expect(r.canLock).toBe(true);
  });

  it("generation is idempotent (no duplicate payroll periods)", async () => {
    const a = await generateSummary(org.hr, { year: 2026, month: 6 }, {}, NOW);
    const b = await generateSummary(org.hr, { year: 2026, month: 6 }, {}, NOW);
    expect(a.period.id).toBe(b.period.id);
    expect(await prisma.payrollPeriod.count()).toBe(1);
  });

  it("locks a period with an immutable snapshot and blocks every later modification", async () => {
    await work(org.emp1, "2026-06-01", "09:00", "17:00");
    const inc = await prisma.attendanceSession.create({ data: { employeeId: org.emp1.id, attendanceDate: dateToDb("2026-06-03"), punchIn: ist("2026-06-03T09:00"), status: "INCOMPLETE", reviewFlag: "MISSING_OUT" } });
    const g = await generateSummary(org.hr, { year: 2026, month: 6 }, {}, NOW);
    const locked = await lockPeriod(org.hr, g.period.id, {}, NOW);
    expect(locked.period.status).toBe("LOCKED");
    expect(locked.period.lockedBy).toBe(org.hr.id);
    expect(locked.snapshotRows).toBe(3);

    const snap = await prisma.payrollAttendanceSnapshot.findFirstOrThrow({ where: { employeeId: org.emp1.id } });
    expect(snap.totalWorkedMinutes).toBe(480);
    expect(snap.employeeNameSnapshot).toBe("User E1");

    // punches dated in the locked month
    expect(await code(punchIn(org.emp2, {}, ist("2026-06-15T09:00")))).toBe("PERIOD_LOCKED");
    // manager and HR regularization
    const reg = { sessionId: inc.id, correctedPunchIn: "2026-06-03T09:00", correctedPunchOut: "2026-06-03T18:00", reason: "Forgot to punch out", remark: "Verified with team lead." };
    expect(await code(regularizeSession(org.mgrEng, reg, {}, NOW))).toBe("PERIOD_LOCKED");
    expect(await code(regularizeSession(org.hr, reg, {}, NOW))).toBe("PERIOD_LOCKED");
    // direct database writes are rejected by the trigger
    await expect(prisma.attendanceSession.update({ where: { id: inc.id }, data: { status: "COMPLETED", punchOut: ist("2026-06-03T18:00") } })).rejects.toThrow(/PAYROLL_PERIOD_LOCKED/);
    await expect(prisma.attendanceSession.delete({ where: { id: inc.id } })).rejects.toThrow(/PAYROLL_PERIOD_LOCKED/);
    await expect(prisma.payrollPeriod.update({ where: { id: g.period.id }, data: { status: "OPEN", lockedAt: null, lockedBy: null } })).rejects.toThrow(/PAYROLL_PERIOD_LOCKED/);
    await expect(prisma.payrollAttendanceSnapshot.update({ where: { id: snap.id }, data: { totalWorkedMinutes: 1 } })).rejects.toThrow(/IMMUTABLE/);
    // locking twice
    expect(await code(lockPeriod(org.hr, g.period.id, {}, NOW))).toBe("CONFLICT");
    // regenerating returns the snapshot
    expect((await generateSummary(org.hr, { year: 2026, month: 6 }, {}, NOW)).source).toBe("SNAPSHOT");
    // employee renamed later: snapshot keeps the historical name
    await prisma.user.update({ where: { id: org.emp1.id }, data: { name: "Renamed" } });
    expect((await prisma.payrollAttendanceSnapshot.findFirstOrThrow({ where: { employeeId: org.emp1.id } })).employeeNameSnapshot).toBe("User E1");
    // the next month is unaffected
    expect(await code(punchIn(org.emp2, {}, ist("2026-07-01T09:00")))).toBe("OK");
  });

  it("only HR can lock, and only after the month has ended", async () => {
    const g = await generateSummary(org.hr, { year: 2026, month: 7 }, {}, NOW);
    expect(g.canLock).toBe(false);
    expect(await code(lockPeriod(org.hr, g.period.id, {}, NOW))).toBe("UNPROCESSABLE");
    const june = await generateSummary(org.hr, { year: 2026, month: 6 }, {}, NOW);
    expect(await code(lockPeriod(org.mgrEng, june.period.id, {}, NOW))).toBe("FORBIDDEN");
    expect(await code(generateSummary(org.mgrEng, { year: 2026, month: 6 }, {}, NOW))).toBe("FORBIDDEN");
  });

  it("converts still-open sessions to incomplete when locking", async () => {
    await punchIn(org.emp1, {}, ist("2026-06-30T22:00"));
    const g = await generateSummary(org.hr, { year: 2026, month: 6 }, {}, NOW);
    await lockPeriod(org.hr, g.period.id, {}, NOW);
    const s = await prisma.attendanceSession.findFirstOrThrow({ where: { employeeId: org.emp1.id } });
    expect(s.status).toBe("INCOMPLETE");
    // employee is not stuck: they can punch in again in the new month
    expect(await code(punchIn(org.emp1, {}, ist("2026-07-06T09:00")))).toBe("OK");
  });

  it("serializes concurrent lock and regularization consistently", async () => {
    const inc = await prisma.attendanceSession.create({ data: { employeeId: org.emp1.id, attendanceDate: dateToDb("2026-06-03"), punchIn: ist("2026-06-03T09:00"), status: "INCOMPLETE", reviewFlag: "MISSING_OUT" } });
    const g = await generateSummary(org.hr, { year: 2026, month: 6 }, {}, NOW);
    const reg = { sessionId: inc.id, correctedPunchIn: "2026-06-03T09:00", correctedPunchOut: "2026-06-03T18:00", reason: "Forgot to punch out", remark: "Verified with team lead." };
    const [lockRes, regRes] = await Promise.allSettled([lockPeriod(org.hr, g.period.id, {}, NOW), regularizeSession(org.mgrEng, reg, {}, NOW)]);
    expect(lockRes.status).toBe("fulfilled");
    const snap = await prisma.payrollAttendanceSnapshot.findFirstOrThrow({ where: { employeeId: org.emp1.id } });
    if (regRes.status === "fulfilled") {
      // regularization committed before the lock: it must be in the snapshot
      expect(snap.regularizedDays).toBe(1);
      expect(snap.totalWorkedMinutes).toBe(540);
    } else {
      expect((regRes.reason as AppError).code).toBe("PERIOD_LOCKED");
      expect(snap.incompleteDays).toBe(1);
      expect(snap.totalWorkedMinutes).toBe(0);
    }
  });
});
