import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { dateToDb } from "@/lib/time";
import { regularizeSession } from "@/services/regularization.service";
import { ist, resetDb, seedOrg } from "../helpers";

let org: Awaited<ReturnType<typeof seedOrg>>;
const NOW = ist("2026-06-20T12:00");
beforeEach(async () => {
  await resetDb();
  org = await seedOrg();
});

const code = async (p: Promise<unknown>) => {
  try { await p; return "OK"; } catch (e) { return e instanceof AppError ? e.code : String(e); }
};

async function incomplete(employeeId: string, date = "2026-06-10", time = "09:00") {
  return prisma.attendanceSession.create({
    data: { employeeId, attendanceDate: dateToDb(date), punchIn: ist(`${date}T${time}`), status: "INCOMPLETE", reviewFlag: "MISSING_OUT" },
  });
}
const input = (sessionId: string, inAt = "2026-06-10T09:00", outAt = "2026-06-10T18:00") => ({
  sessionId, correctedPunchIn: inAt, correctedPunchOut: outAt, reason: "Forgot to punch out", remark: "Verified with the team lead.",
});

describe("regularization", () => {
  it("corrects an incomplete session, preserves the original and writes an audit trail", async () => {
    const s = await incomplete(org.emp1.id);
    const r = await regularizeSession(org.mgrEng, input(s.id), { ipAddress: "1.2.3.4" }, NOW);
    expect(r.session.status).toBe("REGULARIZED");
    expect(r.session.punchOut?.toISOString()).toBe(ist("2026-06-10T18:00").toISOString());
    const reg = await prisma.attendanceRegularization.findFirstOrThrow({ where: { attendanceSessionId: s.id } });
    expect(reg.originalPunchOut).toBeNull();
    expect(reg.originalStatus).toBe("INCOMPLETE");
    expect(reg.managerId).toBe(org.mgrEng.id);
    expect(reg.remark).toBe("Verified with the team lead.");
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: "ATTENDANCE_REGULARIZED", entityId: s.id } });
    expect(audit.actorId).toBe(org.mgrEng.id);
    expect((audit.oldValue as { punchOut: string | null }).punchOut).toBeNull();
    expect(audit.ipAddress).toBe("1.2.3.4");
  });

  it("enforces department restrictions", async () => {
    const s = await incomplete(org.empSal.id);
    expect(await code(regularizeSession(org.mgrEng, input(s.id), {}, NOW))).toBe("FORBIDDEN");
    expect(await code(regularizeSession(org.emp1, input(s.id), {}, NOW))).toBe("FORBIDDEN");
    expect(await code(regularizeSession(org.mgrSal, input(s.id), {}, NOW))).toBe("OK");
  });

  it("allows HR to regularize any department", async () => {
    const s = await incomplete(org.empSal.id);
    expect(await code(regularizeSession(org.hr, input(s.id), {}, NOW))).toBe("OK");
  });

  it("rejects already-complete and already-regularized sessions", async () => {
    const done = await prisma.attendanceSession.create({
      data: { employeeId: org.emp1.id, attendanceDate: dateToDb("2026-06-11"), punchIn: ist("2026-06-11T09:00"), punchOut: ist("2026-06-11T18:00"), status: "COMPLETED" },
    });
    expect(await code(regularizeSession(org.mgrEng, input(done.id, "2026-06-11T09:00", "2026-06-11T17:00"), {}, NOW))).toBe("UNPROCESSABLE");
    const s = await incomplete(org.emp1.id);
    await regularizeSession(org.mgrEng, input(s.id), {}, NOW);
    expect(await code(regularizeSession(org.mgrEng, input(s.id), {}, NOW))).toBe("UNPROCESSABLE");
  });

  it("allows regularizing a flagged long session", async () => {
    const s = await prisma.attendanceSession.create({
      data: { employeeId: org.emp1.id, attendanceDate: dateToDb("2026-06-12"), punchIn: ist("2026-06-12T08:00"), punchOut: ist("2026-06-12T22:00"), status: "COMPLETED", reviewFlag: "LONG_SESSION" },
    });
    expect(await code(regularizeSession(org.mgrEng, input(s.id, "2026-06-12T08:00", "2026-06-12T18:00"), {}, NOW))).toBe("OK");
  });

  it("rejects invalid timestamps", async () => {
    const s = await incomplete(org.emp1.id);
    // different day
    expect(await code(regularizeSession(org.mgrEng, input(s.id, "2026-06-11T09:00", "2026-06-11T18:00"), {}, NOW))).toBe("UNPROCESSABLE");
    // in the future
    expect(await code(regularizeSession(org.mgrEng, input(s.id, "2026-06-10T09:00", "2026-06-10T18:00"), {}, ist("2026-06-10T12:00")))).toBe("UNPROCESSABLE");
    // longer than max session
    expect(await code(regularizeSession(org.mgrEng, input(s.id, "2026-06-10T01:00", "2026-06-10T23:00"), {}, NOW))).toBe("UNPROCESSABLE");
    // out before in
    expect(await code(regularizeSession(org.mgrEng, input(s.id, "2026-06-10T18:00", "2026-06-10T09:00"), {}, NOW))).toBe("UNPROCESSABLE");
  });

  it("rejects corrections that overlap another session", async () => {
    await prisma.attendanceSession.create({
      data: { employeeId: org.emp1.id, attendanceDate: dateToDb("2026-06-10"), punchIn: ist("2026-06-10T09:00"), punchOut: ist("2026-06-10T13:00"), status: "COMPLETED" },
    });
    const s = await incomplete(org.emp1.id, "2026-06-10", "14:00");
    expect(await code(regularizeSession(org.mgrEng, input(s.id, "2026-06-10T12:00", "2026-06-10T18:00"), {}, NOW))).toBe("UNPROCESSABLE");
    expect(await code(regularizeSession(org.mgrEng, input(s.id, "2026-06-10T14:00", "2026-06-10T18:00"), {}, NOW))).toBe("OK");
  });
});
