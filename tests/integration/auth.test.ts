import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { AppError, fromDatabaseError } from "@/lib/errors";
import { authenticate } from "@/services/auth.service";
import { createEmployee, listEmployees, setEmployeeStatus } from "@/services/employee.service";
import { deleteDepartment } from "@/services/department.service";
import { PASSWORD, resetDb, seedOrg } from "../helpers";

let org: Awaited<ReturnType<typeof seedOrg>>;
beforeEach(async () => {
  await resetDb();
  org = await seedOrg();
});

const code = async (p: Promise<unknown>) => {
  try { await p; return "OK"; } catch (e) { return e instanceof AppError ? e.code : fromDatabaseError(e)?.code ?? String(e); }
};

describe("authentication", () => {
  it("accepts valid credentials by email or employee ID", async () => {
    expect((await authenticate("e1@test.local", PASSWORD)).id).toBe(org.emp1.id);
    expect((await authenticate("e1", PASSWORD)).id).toBe(org.emp1.id);
    expect(await prisma.auditLog.count({ where: { action: "LOGIN" } })).toBe(2);
  });

  it("rejects invalid credentials and unknown users with the same error", async () => {
    expect(await code(authenticate("e1@test.local", "wrong"))).toBe("UNAUTHORIZED");
    expect(await code(authenticate("nobody@test.local", PASSWORD))).toBe("UNAUTHORIZED");
  });

  it("blocks deactivated accounts", async () => {
    expect(await code(authenticate("x1@test.local", PASSWORD))).toBe("FORBIDDEN");
  });

  it("rate-limits repeated failures", async () => {
    for (let i = 0; i < 5; i++) await code(authenticate("e2@test.local", "bad"));
    expect(await code(authenticate("e2@test.local", PASSWORD))).toBe("RATE_LIMITED");
  });
});

describe("role restrictions", () => {
  it("only HR can manage employees", async () => {
    const input = { employeeCode: "N1", name: "New", email: "n1@test.local", role: "EMPLOYEE" as const, departmentId: org.eng.id, password: "Str0ngPass" };
    expect(await code(createEmployee(org.mgrEng, input))).toBe("FORBIDDEN");
    expect(await code(createEmployee(org.emp1, input))).toBe("FORBIDDEN");
    const created = await createEmployee(org.hr, input);
    expect(created.managerId).toBe(org.mgrEng.id); // defaults to department manager
    expect(await code(createEmployee(org.hr, { ...input, employeeCode: "N2" }))).toBe("CONFLICT"); // duplicate email -> 409 via the API error mapper
  });

  it("managers only list their own department", async () => {
    const r = await listEmployees(org.mgrEng, { page: 1, pageSize: 50 });
    expect(r.rows.every((e) => e.departmentId === org.eng.id && e.role === "EMPLOYEE")).toBe(true);
  });

  it("deactivation revokes sessions", async () => {
    await prisma.authSession.create({ data: { tokenHash: "x".repeat(64), userId: org.emp1.id, expiresAt: new Date(Date.now() + 1e6) } });
    await setEmployeeStatus(org.hr, org.emp1.id, "INACTIVE");
    expect(await prisma.authSession.count({ where: { userId: org.emp1.id } })).toBe(0);
  });

  it("refuses to delete a department that still has employees", async () => {
    expect(await code(deleteDepartment(org.hr, org.eng.id))).toBe("CONFLICT");
  });
});
