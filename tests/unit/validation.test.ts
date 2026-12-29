import { describe, expect, it } from "vitest";
import { createEmployeeSchema, loginSchema, regularizationSchema } from "@/lib/validation/schemas";
import { csvCell, toCsv } from "@/services/report.service";

describe("validation schemas", () => {
  it("requires login fields", () => {
    expect(loginSchema.safeParse({ identifier: "", password: "x" }).success).toBe(false);
    expect(loginSchema.safeParse({ identifier: "  hr@pulsehr.demo ", password: "x" }).data?.identifier).toBe("hr@pulsehr.demo");
  });
  it("rejects regularizations with OUT before IN or a short remark", () => {
    const base = { sessionId: "6f1c1c0e-8a5f-4e8e-9a0b-3d1c2b4a5e6f", reason: "Forgot to punch out", remark: "Verified with team lead" };
    expect(regularizationSchema.safeParse({ ...base, correctedPunchIn: "2026-12-01T18:00", correctedPunchOut: "2026-12-01T09:00" }).success).toBe(false);
    expect(regularizationSchema.safeParse({ ...base, remark: "short", correctedPunchIn: "2026-12-01T09:00", correctedPunchOut: "2026-12-01T18:00" }).success).toBe(false);
    expect(regularizationSchema.safeParse({ ...base, correctedPunchIn: "2026-12-01T09:00", correctedPunchOut: "2026-12-01T18:00" }).success).toBe(true);
  });
  it("enforces password strength and normalizes identifiers", () => {
    const e = { employeeCode: "emp-99", name: "Test User", email: "Test@Example.com", role: "EMPLOYEE", departmentId: null, designation: "", managerId: null };
    expect(createEmployeeSchema.safeParse({ ...e, password: "weak" }).success).toBe(false);
    const ok = createEmployeeSchema.parse({ ...e, password: "Str0ngPass" });
    expect(ok.employeeCode).toBe("EMP-99");
    expect(ok.email).toBe("test@example.com");
    expect(ok.designation).toBeNull();
  });
  it("strips control characters", () => {
    expect(loginSchema.parse({ identifier: "a\u0000b", password: "x" }).identifier).toBe("ab");
  });
});

describe("CSV export", () => {
  it("escapes delimiters and neutralizes formula injection", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell(null)).toBe("");
    expect(toCsv(["A", "B"], [[1, "x"]])).toBe("A,B\r\n1,x\r\n");
  });
});
