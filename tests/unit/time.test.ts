import { describe, expect, it } from "vitest";
import { addDays, businessDateOf, dateToDb, isDateString, isMonthEnded, monthBounds, utcToZonedInput, zonedInputToUtc, formatMinutes } from "@/lib/time";

describe("business timezone (Asia/Kolkata)", () => {
  it("assigns instants near midnight to the correct business date", () => {
    expect(businessDateOf(new Date("2026-12-31T18:29:00Z"))).toBe("2026-12-31"); // 23:59 IST
    expect(businessDateOf(new Date("2026-12-31T18:31:00Z"))).toBe("2027-01-01"); // 00:01 IST, year boundary
  });
  it("converts wall-clock input to UTC and back", () => {
    const d = zonedInputToUtc("2026-03-01T09:30");
    expect(d.toISOString()).toBe("2026-03-01T04:00:00.000Z");
    expect(utcToZonedInput(d)).toBe("2026-03-01T09:30");
  });
  it("stores DATE values at UTC midnight", () => {
    expect(dateToDb("2026-02-28").toISOString()).toBe("2026-02-28T00:00:00.000Z");
    expect(() => dateToDb("2026-02-30")).toThrow();
  });
});

describe("month and date boundaries", () => {
  it("computes month bounds including leap years and December", () => {
    expect(monthBounds(2028, 2)).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(monthBounds(2026, 2).to).toBe("2026-02-28");
    expect(monthBounds(2026, 12)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });
  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("knows whether a month has ended in business time", () => {
    const jan1Ist = new Date("2026-12-31T18:45:00Z"); // 00:15 IST on 1 Jan 2027
    expect(isMonthEnded(2026, 12, jan1Ist)).toBe(true);
    expect(isMonthEnded(2026, 12, new Date("2026-12-31T18:00:00Z"))).toBe(false);
    expect(isMonthEnded(2027, 1, jan1Ist)).toBe(false);
  });
  it("validates date strings", () => {
    expect(isDateString("2026-12-29")).toBe(true);
    expect(isDateString("2026-13-01")).toBe(false);
    expect(isDateString("29-12-2026")).toBe(false);
  });
  it("formats minutes", () => {
    expect(formatMinutes(465)).toBe("7h 45m");
    expect(formatMinutes(45)).toBe("45m");
    expect(formatMinutes(120)).toBe("2h");
  });
});
