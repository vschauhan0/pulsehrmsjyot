import type { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { Actor } from "@/types";

// bcrypt hash of "PulseHR@123" (cost 12) – avoids hashing in every test.
export const PASSWORD = "PulseHR@123";
export const PASSWORD_HASH = "$2b$12$oeiI8h6H/iopZPTt8zR0YOh1fDhyoRvuzu0bx4hOYrQMPIAJyz8r6";

export async function resetDb() {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE audit_logs, payroll_attendance_snapshots, payroll_periods,
    attendance_regularizations, attendance_sessions, auth_sessions, users, departments RESTART IDENTITY CASCADE`);
}

export function actorOf(u: { id: string; role: Role; departmentId: string | null; name: string; employeeCode: string }): Actor {
  return { id: u.id, role: u.role, departmentId: u.departmentId, name: u.name, employeeCode: u.employeeCode };
}

/** Two departments, a manager each, HR, and employees. */
export async function seedOrg() {
  const eng = await prisma.department.create({ data: { code: "ENG", name: "Engineering" } });
  const sal = await prisma.department.create({ data: { code: "SAL", name: "Sales" } });
  const mk = (code: string, role: Role, departmentId: string | null, status: "ACTIVE" | "INACTIVE" = "ACTIVE") =>
    prisma.user.create({ data: { employeeCode: code, name: `User ${code}`, email: `${code.toLowerCase()}@test.local`, role, departmentId, passwordHash: PASSWORD_HASH, status } });
  const hr = await mk("HR1", "HR_ADMIN", null);
  const mgrEng = await mk("MGRE", "MANAGER", eng.id);
  const mgrSal = await mk("MGRS", "MANAGER", sal.id);
  const emp1 = await mk("E1", "EMPLOYEE", eng.id);
  const emp2 = await mk("E2", "EMPLOYEE", eng.id);
  const empSal = await mk("S1", "EMPLOYEE", sal.id);
  const inactive = await mk("X1", "EMPLOYEE", eng.id, "INACTIVE");
  await prisma.department.update({ where: { id: eng.id }, data: { managerId: mgrEng.id } });
  await prisma.department.update({ where: { id: sal.id }, data: { managerId: mgrSal.id } });
  return {
    eng, sal,
    hr: actorOf(hr), mgrEng: actorOf(mgrEng), mgrSal: actorOf(mgrSal),
    emp1: actorOf(emp1), emp2: actorOf(emp2), empSal: actorOf(empSal), inactive: actorOf(inactive),
  };
}

/** Wall clock in Asia/Kolkata (UTC+05:30) -> Date. */
export const ist = (s: string) => new Date(`${s}:00+05:30`);
