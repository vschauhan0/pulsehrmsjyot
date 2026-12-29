import type { Prisma } from "@prisma/client";
import { prisma, type Tx } from "@/lib/prisma";
import type { Actor, RequestMeta } from "@/types";

export interface AuditEntry {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  oldValue?: unknown;
  newValue?: unknown;
  meta?: RequestMeta;
}

const json = (v: unknown) =>
  v === undefined || v === null ? undefined : (JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue);

export async function writeAudit(entry: AuditEntry, tx: Tx = prisma) {
  await tx.auditLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      oldValue: json(entry.oldValue),
      newValue: json(entry.newValue),
      ipAddress: entry.meta?.ipAddress ?? null,
    },
  });
}

export interface AuditFilter {
  action?: string;
  entityType?: string;
  actorId?: string;
  q?: string;
  page: number;
  pageSize: number;
}

export async function listAuditLogs(_actor: Actor, f: AuditFilter) {
  const where: Prisma.AuditLogWhereInput = {
    ...(f.action ? { action: f.action } : {}),
    ...(f.entityType ? { entityType: f.entityType } : {}),
    ...(f.actorId ? { actorId: f.actorId } : {}),
    ...(f.q
      ? {
          OR: [
            { entityId: { contains: f.q, mode: "insensitive" } },
            { actor: { name: { contains: f.q, mode: "insensitive" } } },
            { actor: { employeeCode: { contains: f.q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (f.page - 1) * f.pageSize,
      take: f.pageSize,
      include: { actor: { select: { name: true, employeeCode: true, role: true } } },
    }),
  ]);
  return { total, page: f.page, pageSize: f.pageSize, rows };
}

export async function distinctAuditActions(): Promise<string[]> {
  const rows = await prisma.auditLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } });
  return rows.map((r) => r.action);
}
