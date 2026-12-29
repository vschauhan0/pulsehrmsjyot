import { prisma, type Tx } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import type { Actor, RequestMeta } from "@/types";
import { writeAudit } from "./audit.service";

export interface DepartmentInput {
  code: string;
  name: string;
  description?: string | null;
  managerId?: string | null;
  status: "ACTIVE" | "INACTIVE";
}

export async function listDepartments() {
  const depts = await prisma.department.findMany({
    orderBy: { code: "asc" },
    include: {
      manager: { select: { id: true, name: true, employeeCode: true } },
      _count: { select: { members: true } },
    },
  });
  const active = await prisma.user.groupBy({
    by: ["departmentId"],
    where: { status: "ACTIVE", departmentId: { not: null } },
    _count: { _all: true },
  });
  const activeMap = new Map(active.map((a) => [a.departmentId, a._count._all]));
  return depts.map((d) => ({ ...d, memberCount: d._count.members, activeMemberCount: activeMap.get(d.id) ?? 0 }));
}

/** Assign a manager to a department: the manager joins that department and leaves any other one they managed. */
async function assignManager(tx: Tx, departmentId: string, managerId: string | null | undefined) {
  if (!managerId) return;
  const mgr = await tx.user.findUnique({ where: { id: managerId } });
  if (!mgr || mgr.role !== "MANAGER" || mgr.status !== "ACTIVE") {
    throw errors.unprocessable("Assigned manager must be an active user with the MANAGER role.");
  }
  await tx.department.updateMany({ where: { managerId, id: { not: departmentId } }, data: { managerId: null } });
  if (mgr.departmentId !== departmentId) {
    await tx.user.update({ where: { id: managerId }, data: { departmentId } });
  }
}

export async function createDepartment(actor: Actor, input: DepartmentInput, meta: RequestMeta = {}) {
  if (actor.role !== "HR_ADMIN") throw errors.forbidden();
  return prisma.$transaction(async (tx) => {
    const dept = await tx.department.create({
      data: { code: input.code, name: input.name, description: input.description ?? null, status: input.status },
    });
    await assignManager(tx, dept.id, input.managerId);
    const saved = await tx.department.update({ where: { id: dept.id }, data: { managerId: input.managerId ?? null } });
    await writeAudit({ actorId: actor.id, action: "DEPARTMENT_CREATED", entityType: "Department", entityId: dept.id, newValue: saved, meta }, tx);
    return saved;
  });
}

export async function updateDepartment(actor: Actor, id: string, input: DepartmentInput, meta: RequestMeta = {}) {
  if (actor.role !== "HR_ADMIN") throw errors.forbidden();
  return prisma.$transaction(async (tx) => {
    const before = await tx.department.findUnique({ where: { id } });
    if (!before) throw errors.notFound("Department not found");
    if (input.status === "INACTIVE" && before.status === "ACTIVE") {
      const active = await tx.user.count({ where: { departmentId: id, status: "ACTIVE" } });
      if (active > 0) {
        throw errors.conflict(`Cannot deactivate: ${active} active employee(s) belong to this department. Reassign them first.`);
      }
    }
    await assignManager(tx, id, input.managerId);
    const saved = await tx.department.update({
      where: { id },
      data: { code: input.code, name: input.name, description: input.description ?? null, status: input.status, managerId: input.managerId ?? null },
    });
    await writeAudit({ actorId: actor.id, action: "DEPARTMENT_UPDATED", entityType: "Department", entityId: id, oldValue: before, newValue: saved, meta }, tx);
    return saved;
  });
}

export async function deleteDepartment(actor: Actor, id: string, meta: RequestMeta = {}) {
  if (actor.role !== "HR_ADMIN") throw errors.forbidden();
  return prisma.$transaction(async (tx) => {
    const dept = await tx.department.findUnique({ where: { id } });
    if (!dept) throw errors.notFound("Department not found");
    const members = await tx.user.count({ where: { departmentId: id } });
    if (members > 0) {
      throw errors.conflict(
        `Cannot delete "${dept.name}": ${members} employee record(s) are still assigned. Reassign them to another department first (or mark the department inactive).`,
      );
    }
    await tx.department.delete({ where: { id } });
    await writeAudit({ actorId: actor.id, action: "DEPARTMENT_DELETED", entityType: "Department", entityId: id, oldValue: dept, meta }, tx);
    return { id };
  });
}
