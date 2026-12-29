import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { getToday, listDayRows, monthlySummary, punchIn, punchOut } from "@/services/attendance.service";
import { ist, resetDb, seedOrg } from "../helpers";

let org: Awaited<ReturnType<typeof seedOrg>>;
beforeEach(async () => {
  await resetDb();
  org = await seedOrg();
});

const code = async (p: Promise<unknown>) => {
  try { await p; return "OK"; } catch (e) { return e instanceof AppError ? e.code : String(e); }
};

describe("punching", () => {
  it("records IN and OUT with server timestamps and computes worked hours", async () => {
    const r = await punchIn(org.emp1, {}, ist("2026-06-10T09:00"));
    expect(r.session.status).toBe("OPEN");
    expect(r.session.attendanceDate.toISOString().slice(0, 10)).toBe("2026-06-10");
    const o = await punchOut(org.emp1, {}, ist("2026-06-10T17:30"));
    expect(o.session.status).toBe("COMPLETED");
    const today = await getToday(org.emp1.id, ist("2026-06-10T18:00"));
    expect(today.summary.workedMinutes).toBe(510);
    expect(await prisma.auditLog.count({ where: { action: { in: ["PUNCH_IN", "PUNCH_OUT"] } } })).toBe(2);
  });

  it("supports multiple sessions per day", async () => {
    await punchIn(org.emp1, {}, ist("2026-06-10T09:00"));
    await punchOut(org.emp1, {}, ist("2026-06-10T13:00"));
    await punchIn(org.emp1, {}, ist("2026-06-10T13:45"));
    await punchOut(org.emp1, {}, ist("2026-06-10T18:00"));
    const today = await getToday(org.emp1.id, ist("2026-06-10T19:00"));
    expect(today.summary.totalSessions).toBe(2);
    expect(today.summary.workedMinutes).toBe(240 + 255);
    expect(today.summary.status).toBe("COMPLETE");
  });

  it("rejects duplicate IN and OUT without IN", async () => {
    expect(await code(punchOut(org.emp1, {}, ist("2026-06-10T08:00")))).toBe("CONFLICT");
    await punchIn(org.emp1, {}, ist("2026-06-10T09:00"));
    expect(await code(punchIn(org.emp1, {}, ist("2026-06-10T09:05")))).toBe("CONFLICT");
  });

  it("handles concurrent punch-in requests: exactly one succeeds", async () => {
    const now = ist("2026-06-10T09:00");
    const results = await Promise.allSettled(Array.from({ length: 6 }, () => punchIn(org.emp1, {}, now)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await prisma.attendanceSession.count({ where: { employeeId: org.emp1.id } })).toBe(1);
  });

  it("flags a stale open session as incomplete and allows a new IN", async () => {
    await punchIn(org.emp1, {}, ist("2026-06-10T09:00"));
    const r = await punchIn(org.emp1, {}, ist("2026-06-11T09:00"));
    expect(r.warning).toMatch(/flagged/);
    const old = await prisma.attendanceSession.findFirstOrThrow({ where: { employeeId: org.emp1.id, punchIn: ist("2026-06-10T09:00") } });
    expect(old.status).toBe("INCOMPLETE");
    expect(old.reviewFlag).toBe("MISSING_OUT");
  });

  it("rejects punch OUT after the maximum session length and flags it", async () => {
    await punchIn(org.emp1, {}, ist("2026-06-10T09:00"));
    expect(await code(punchOut(org.emp1, {}, ist("2026-06-11T02:00")))).toBe("CONFLICT");
    const s = await prisma.attendanceSession.findFirstOrThrow({ where: { employeeId: org.emp1.id } });
    expect(s.status).toBe("INCOMPLETE");
  });

  it("attributes an overnight session to the start date and flags > 12h sessions", async () => {
    await punchIn(org.emp1, {}, ist("2026-06-30T20:00"));
    const o = await punchOut(org.emp1, {}, ist("2026-07-01T04:00"));
    expect(o.session.attendanceDate.toISOString().slice(0, 10)).toBe("2026-06-30");
    const june = await monthlySummary({ id: org.emp1.id }, 2026, 6, ist("2026-07-02T10:00"));
    expect(june[0].totalWorkedMinutes).toBe(480);
    const july = await monthlySummary({ id: org.emp1.id }, 2026, 7, ist("2026-07-02T10:00"));
    expect(july[0].totalWorkedMinutes).toBe(0);

    await punchIn(org.emp2, {}, ist("2026-06-10T07:00"));
    const long = await punchOut(org.emp2, {}, ist("2026-06-10T20:30"));
    expect(long.session.reviewFlag).toBe("LONG_SESSION");
  });

  it("blocks inactive employees and non-employee roles from punching", async () => {
    expect(await code(punchIn(org.inactive, {}, ist("2026-06-10T09:00")))).toBe("FORBIDDEN");
    expect(await code(punchIn(org.mgrEng, {}, ist("2026-06-10T09:00")))).toBe("FORBIDDEN");
  });

  it("scopes attendance listings by role", async () => {
    await punchIn(org.emp1, {}, ist("2026-06-10T09:00"));
    await punchIn(org.empSal, {}, ist("2026-06-10T09:00"));
    const q = { from: "2026-06-01", to: "2026-06-30", page: 1, pageSize: 50 };
    const now = ist("2026-06-10T10:00");
    expect((await listDayRows(org.emp1, q, now)).rows.map((r) => r.employee.id)).toEqual([org.emp1.id]);
    expect((await listDayRows(org.mgrEng, q, now)).rows.map((r) => r.employee.id)).toEqual([org.emp1.id]);
    expect((await listDayRows(org.hr, q, now)).total).toBe(2);
    // A manager cannot widen scope through the employeeId filter.
    expect((await listDayRows(org.mgrEng, { ...q, employeeId: org.empSal.id }, now)).total).toBe(0);
  });

  it("includes active employees with no records in monthly summaries", async () => {
    const rows = await monthlySummary({}, 2026, 6, ist("2026-07-02T10:00"));
    expect(rows.map((r) => r.employeeCode).sort()).toEqual(["E1", "E2", "S1"]);
    expect(rows.every((r) => r.status === "NO_RECORDS")).toBe(true);
  });
});
