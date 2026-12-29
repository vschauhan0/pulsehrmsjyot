import type { Prisma, Role } from "@prisma/client";
import { prisma, type Tx } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { hashPassword } from "@/lib/auth/password";
import type { Actor, RequestMeta } from "@/types";
import { writeAudit } from "./audit.service";

export const employeeSelect = {
  id: true,
  employeeCode: true,
  name: true,
  email: true,
  role: true,
  status: true,
  designation: true,
  departmentId: true,
  managerId: true,
  createdAt: true,
  updatedAt: true,
  department: { select: { id: true, name: true, code: true } },
  manager: { select: { id: true, name: true, employeeCode: true } },
} satisfies Prisma.UserSelect;

export type EmployeeDTO = Prisma.UserGetPayload<{ select: typeof employeeSelect }>;

/** Which users can this actor list? HR: all. Manager: own department's employees. */
function listScope(actor: Actor): Prisma.UserWhereInput {
  if (actor.role === "HR_ADMIN") return {};
  if (actor.role === "MANAGER") {
    return { departmentId: actor.departmentId ?? "00000000-0000-0000-0000-000000000000", role: "EMPLOYEE" };
  }
  return { id: actor.id };
}

export interface EmployeeFilter {
  q?: string;
  departmentId?: string;
  role?: Role;
  status?: "ACTIVE" | "INACTIVE";
  page: number;
  pageSize: number;
}

export async function listEmployees(actor: Actor, f: EmployeeFilter) {
  const where: Prisma.UserWhereInput = {
    AND: [
      listScope(actor),
      f.departmentId ? { departmentId: f.departmentId } : {},
      f.role ? { role: f.role } : {},
      f.status ? { status: f.status } : {},
      f.q
        ? { OR: [
            { name: { contains: f.q, mode: "insensitive" } },
            { employeeCode: { contains: f.q, mode: "insensitive" } },
            { email: { contains: f.q, mode: "insensitive" } },
            { designation: { contains: f.q, mode: "insensitive" } },
          ] }
        : {},
    ],
  };
  const [total, rows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: employeeSelect,
      orderBy: [{ employeeCode: "asc" }],
      skip: (f.page - 1) * f.pageSize,
      take: f.pageSize,
    }),
  ]);
  return { total, page: f.page, pageSize: f.pageSize, rows };
}

export async function getEmployee(actor: Actor, id: string) {
  const emp = await prisma.user.findFirst({ where: { AND: [{ id }, listScope(actor)] }, select: employeeSelect });
  if (!emp) throw errors.notFound("Employee not found");
  return emp;
}

export interface EmployeeInput {
  employeeCode: string;
  name: string;
  email: string;
  role: Role;
  departmentId?: string | null;
  designation?: string | null;
  managerId?: string | null;
}

async function validateRelations(tx: Tx, input: EmployeeInput, selfId?: string) {
  if (input.role !== "HR_ADMIN" && !input.departmentId) {
    throw errors.unprocessable("Employees and managers must be assigned to a department.");
  }
  let departmentManagerId: string | null = null;
  if (input.departmentId) {
    const dept = await tx.department.findUnique({ where: { id: input.departmentId } });
    if (!dept) throw errors.unprocessable("Selected department does not exist.");
    if (dept.status !== "ACTIVE") throw errors.unprocessable("Selected department is inactive.");
    departmentManagerId = dept.managerId;
  }
  if (input.managerId) {
    if (input.managerId === selfId) throw errors.unprocessable("An employee cannot report to themselves.");
    const mgr = await tx.user.findUnique({ where: { id: input.managerId } });
    if (!mgr || mgr.role !== "MANAGER" || mgr.status !== "ACTIVE") {
      throw errors.unprocessable("Reporting manager must be an active user with the MANAGER role.");
    }
  }
  return { departmentManagerId };
}

export async function createEmployee(actor: Actor, input: EmployeeInput & { password: string }, meta: RequestMeta = {}) {
  if (actor.role !== "HR_ADMIN") throw errors.forbidden();
  const passwordHash = await hashPassword(input.password);
  return prisma.$transaction(async (tx) => {
    const { departmentManagerId } = await validateRelations(tx, input);
    const managerId = input.managerId ?? (input.role === "EMPLOYEE" ? departmentManagerId : null);
    const created = await tx.user.create({
      data: {
        employeeCode: input.employeeCode,
        name: input.name,
        email: input.email,
        role: input.role,
        departmentId: input.departmentId ?? null,
        designation: input.designation ?? null,
        managerId,
        passwordHash,
      },
      select: employeeSelect,
    });
    await writeAudit({ actorId: actor.id, action: "EMPLOYEE_CREATED", entityType: "User", entityId: created.id, newValue: snapshot(created), meta }, tx);
    return created;
  });
}

const snapshot = (e: EmployeeDTO) => ({
  employeeCode: e.employeeCode, name: e.name, email: e.email, role: e.role, status: e.status,
  department: e.department?.name ?? null, designation: e.designation, managerId: e.managerId,
});

export async function updateEmployee(actor: Actor, id: string, input: EmployeeInput, meta: RequestMeta = {}) {
  if (actor.role !== "HR_ADMIN") throw errors.forbidden();
  return prisma.$transaction(async (tx) => {
    const before = await tx.user.findUnique({ where: { id }, select: employeeSelect });
    if (!before) throw errors.notFound("Employee not found");
    if (before.id === actor.id && input.role !== "HR_ADMIN") {
      throw errors.unprocessable("You cannot remove your own HR administrator role.");
    }
    await validateRelations(tx, input, id);

    // A manager who is moved out of their department, or demoted, stops managing it.
    const managed = await tx.department.findUnique({ where: { managerId: id } });
    if (managed && (input.role !== "MANAGER" || input.departmentId !== managed.id)) {
      await tx.department.update({ where: { id: managed.id }, data: { managerId: null } });
    }
    if (before.role === "MANAGER" && input.role !== "MANAGER") {
      await tx.user.updateMany({ where: { managerId: id }, data: { managerId: null } });
    }

    const updated = await tx.user.update({
      where: { id },
      data: {
        employeeCode: input.employeeCode,
        name: input.name,
        email: input.email,
        role: input.role,
        departmentId: input.departmentId ?? null,
        designation: input.designation ?? null,
        managerId: input.managerId ?? null,
      },
      select: employeeSelect,
    });
    await writeAudit({ actorId: actor.id, action: "EMPLOYEE_UPDATED", entityType: "User", entityId: id, oldValue: snapshot(before), newValue: snapshot(updated), meta }, tx);
    if (before.departmentId !== updated.departmentId) {
      await writeAudit({ actorId: actor.id, action: "EMPLOYEE_DEPARTMENT_CHANGED", entityType: "User", entityId: id,
        oldValue: { department: before.department?.name ?? null }, newValue: { department: updated.department?.name ?? null }, meta }, tx);
    }
    return updated;
  });
}

export async function setEmployeeStatus(actor: Actor, id: string, status: "ACTIVE" | "INACTIVE", meta: RequestMeta = {}) {
  if (actor.role !== "HR_ADMIN") throw errors.forbidden();
  if (id === actor.id && status === "INACTIVE") throw errors.unprocessable("You cannot deactivate your own account.");
  return prisma.$transaction(async (tx) => {
    const before = await tx.user.findUnique({ where: { id }, select: { status: true } });
    if (!before) throw errors.notFound("Employee not found");
    const updated = await tx.user.update({ where: { id }, data: { status }, select: employeeSelect });
    if (status === "INACTIVE") {
      // Revoke all login sessions immediately.
      await tx.authSession.deleteMany({ where: { userId: id } });
      // A deactivated manager no longer manages a department.
      await tx.department.updateMany({ where: { managerId: id }, data: { managerId: null } });
    }
    await writeAudit({ actorId: actor.id, action: status === "ACTIVE" ? "EMPLOYEE_ACTIVATED" : "EMPLOYEE_DEACTIVATED", entityType: "User", entityId: id,
      oldValue: { status: before.status }, newValue: { status }, meta }, tx);
    return updated;
  });
}

export async function listManagers() {
  return prisma.user.findMany({
    where: { role: "MANAGER", status: "ACTIVE" },
    select: { id: true, name: true, employeeCode: true, departmentId: true },
    orderBy: { name: "asc" },
  });
}

export async function listEmployeeOptions(actor: Actor) {
  return prisma.user.findMany({
    where: { AND: [listScope(actor), { role: "EMPLOYEE" }] },
    select: { id: true, name: true, employeeCode: true },
    orderBy: { employeeCode: "asc" },
  });
}
