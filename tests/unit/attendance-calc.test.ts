import { describe, expect, it } from "vitest";
import { overlapsAny, summarizeDay, summarizeDays, summarizeMonth, type SessionLike } from "@/lib/attendance-calc";

const t = (s: string) => new Date(`${s}:00+05:30`);
let n = 0;
const s = (inAt: string, outAt: string | null, status: SessionLike["status"], reviewFlag: string | null = null): SessionLike => ({
  id: `s${++n}`, punchIn: t(inAt), punchOut: outAt ? t(outAt) : null, status, reviewFlag,
});
const NOW = t("2026-12-10T20:00");

describe("summarizeDay", () => {
  it("sums multiple completed sessions", () => {
    const d = summarizeDay("2026-12-10", [s("2026-12-10T09:00", "2026-12-10T13:00", "COMPLETED"), s("2026-12-10T13:45", "2026-12-10T18:15", "COMPLETED")], NOW);
    expect(d.workedMinutes).toBe(4 * 60 + 4 * 60 + 30);
    expect(d.totalSessions).toBe(2);
    expect(d.present).toBe(true);
    expect(d.status).toBe("COMPLETE");
    expect(d.firstIn?.toISOString()).toBe(t("2026-12-10T09:00").toISOString());
    expect(d.lastOut?.toISOString()).toBe(t("2026-12-10T18:15").toISOString());
  });

  it("does not count an active session as worked time", () => {
    const d = summarizeDay("2026-12-10", [s("2026-12-10T09:00", "2026-12-10T12:00", "COMPLETED"), s("2026-12-10T19:00", null, "OPEN")], NOW);
    expect(d.workedMinutes).toBe(180);
    expect(d.activeMinutes).toBe(60);
    expect(d.status).toBe("IN_PROGRESS");
  });

  it("treats an OPEN session older than the max length as a missed punch-out", () => {
    const d = summarizeDay("2026-12-09", [s("2026-12-09T03:00", null, "OPEN")], NOW);
    expect(d.isActive).toBe(false);
    expect(d.hasIncomplete).toBe(true);
    expect(d.status).toBe("INCOMPLETE");
    expect(d.present).toBe(false);
    expect(d.workedMinutes).toBe(0);
  });

  it("a day can be present and incomplete at the same time", () => {
    const d = summarizeDay("2026-12-08", [s("2026-12-08T09:00", "2026-12-08T13:00", "COMPLETED"), s("2026-12-08T14:00", null, "INCOMPLETE")], NOW);
    expect(d.present).toBe(true);
    expect(d.status).toBe("INCOMPLETE");
    expect(d.workedMinutes).toBe(240);
  });

  it("flags long sessions as pending review and regularized days", () => {
    expect(summarizeDay("2026-12-07", [s("2026-12-07T08:00", "2026-12-07T22:00", "COMPLETED", "LONG_SESSION")], NOW).status).toBe("PENDING_REVIEW");
    const r = summarizeDay("2026-12-06", [s("2026-12-06T09:00", "2026-12-06T18:00", "REGULARIZED")], NOW);
    expect(r.status).toBe("REGULARIZED");
    expect(r.workedMinutes).toBe(540);
  });

  it("attributes an overnight session to its start date", () => {
    const d = summarizeDay("2026-12-05", [s("2026-12-05T22:00", "2026-12-06T06:00", "COMPLETED")], NOW);
    expect(d.workedMinutes).toBe(480);
  });
});

describe("summarizeMonth", () => {
  it("aggregates days and distinguishes presence from completeness", () => {
    const days = summarizeDays([
      { ...s("2026-12-01T09:00", "2026-12-01T17:00", "COMPLETED"), attendanceDate: "2026-12-01" },
      { ...s("2026-12-02T09:00", "2026-12-02T13:00", "COMPLETED"), attendanceDate: "2026-12-02" },
      { ...s("2026-12-02T14:00", null, "INCOMPLETE"), attendanceDate: "2026-12-02" },
      { ...s("2026-12-03T09:00", null, "INCOMPLETE"), attendanceDate: "2026-12-03" },
      { ...s("2026-12-04T09:00", "2026-12-04T18:00", "REGULARIZED"), attendanceDate: "2026-12-04" },
    ], NOW);
    const m = summarizeMonth(days);
    expect(m.daysPresent).toBe(3);
    expect(m.incompleteDays).toBe(2);
    expect(m.regularizedDays).toBe(1);
    expect(m.totalWorkedMinutes).toBe(480 + 240 + 540);
    expect(m.averageWorkedMinutes).toBe(420);
    expect(m.status).toBe("NEEDS_REVIEW");
  });

  it("reports NO_RECORDS for employees without punches (not absent)", () => {
    expect(summarizeMonth([]).status).toBe("NO_RECORDS");
    expect(summarizeMonth([]).daysPresent).toBe(0);
  });
});

describe("overlapsAny", () => {
  const others = [{ start: t("2026-12-01T09:00"), end: t("2026-12-01T12:00") }, { start: t("2026-12-01T15:00"), end: null }];
  it("detects overlaps with completed and open sessions", () => {
    expect(overlapsAny(t("2026-12-01T11:00"), t("2026-12-01T13:00"), others)).toBe(true);
    expect(overlapsAny(t("2026-12-01T14:00"), t("2026-12-01T16:00"), others)).toBe(true);
    expect(overlapsAny(t("2026-12-01T12:00"), t("2026-12-01T14:30"), others)).toBe(false);
  });
});
