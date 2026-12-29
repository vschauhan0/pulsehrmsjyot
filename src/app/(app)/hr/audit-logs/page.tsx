import { ScrollText } from "lucide-react";
import { requirePageUser } from "@/lib/auth/session";
import { distinctAuditActions, listAuditLogs } from "@/services/audit.service";
import { readParams, type SearchParams } from "@/lib/search-params";
import { formatDateTime } from "@/lib/time";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { FilterField, NativeSelect } from "@/components/shared/form-controls";
import { SectionCard } from "@/components/shared/section-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Audit Logs" };

const ENTITY_TYPES = ["AttendanceSession", "PayrollPeriod", "User", "Department", "Auth", "Report"];

function JsonBlock({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <span className="text-muted-foreground">—</span>;
  return <pre className="max-h-48 max-w-md overflow-auto rounded-md bg-muted/60 p-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap">{JSON.stringify(value, null, 2)}</pre>;
}

export default async function AuditLogsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser(["HR_ADMIN"]);
  const p = await readParams(searchParams);
  const page = Math.max(1, Number(p.page) || 1);
  const actions = await distinctAuditActions();
  const action = actions.includes(p.action) ? p.action : undefined;
  const entityType = ENTITY_TYPES.includes(p.entityType) ? p.entityType : undefined;
  const result = await listAuditLogs(user, { action, entityType, q: p.q?.slice(0, 100), page, pageSize: 25 });

  return (
    <>
      <PageHeader title="Audit logs" description="Append-only record of sensitive operations. Entries cannot be edited or deleted (enforced by a database trigger)." />
      <FilterBar action="/hr/audit-logs">
        <FilterField label="Action">
          <NativeSelect name="action" defaultValue={action ?? ""}>
            <option value="">All actions</option>
            {actions.map((a) => <option key={a} value={a}>{a}</option>)}
          </NativeSelect>
        </FilterField>
        <FilterField label="Entity">
          <NativeSelect name="entityType" defaultValue={entityType ?? ""}>
            <option value="">All entities</option>
            {ENTITY_TYPES.map((e) => <option key={e} value={e}>{e}</option>)}
          </NativeSelect>
        </FilterField>
        <FilterField label="Search"><Input name="q" defaultValue={p.q} placeholder="Actor or entity ID" className="h-8" /></FilterField>
      </FilterBar>
      <SectionCard title={`${result.total} entr${result.total === 1 ? "y" : "ies"}`}>
        {result.rows.length === 0 ? <EmptyState icon={ScrollText} title="No audit entries" /> : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Time</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Entity</TableHead>
                  <TableHead>Changes</TableHead>
                  <TableHead className="pr-4">IP</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.rows.map((r) => (
                  <TableRow key={r.id} className="align-top">
                    <TableCell className="pl-4 whitespace-nowrap tabular-nums">{formatDateTime(r.createdAt)}</TableCell>
                    <TableCell className="whitespace-nowrap">{r.actor ? <><p>{r.actor.name}</p><p className="font-mono text-xs text-muted-foreground">{r.actor.employeeCode}</p></> : <span className="text-muted-foreground">System</span>}</TableCell>
                    <TableCell><span className="rounded-md bg-accent px-2 py-0.5 font-mono text-[11px] font-medium text-accent-foreground">{r.action}</span></TableCell>
                    <TableCell className="whitespace-nowrap"><p className="text-sm">{r.entityType}</p><p className="max-w-[10rem] truncate font-mono text-[11px] text-muted-foreground" title={r.entityId ?? ""}>{r.entityId ?? "—"}</p></TableCell>
                    <TableCell>
                      {r.oldValue || r.newValue ? (
                        <details>
                          <summary className="cursor-pointer text-xs text-primary">View before / after</summary>
                          <div className="mt-2 grid gap-2 lg:grid-cols-2">
                            <div><p className="mb-1 text-[11px] font-medium text-muted-foreground">Before</p><JsonBlock value={r.oldValue} /></div>
                            <div><p className="mb-1 text-[11px] font-medium text-muted-foreground">After</p><JsonBlock value={r.newValue} /></div>
                          </div>
                        </details>
                      ) : <span className="text-xs text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="pr-4 font-mono text-xs text-muted-foreground">{r.ipAddress ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <Pagination basePath="/hr/audit-logs" params={{ action, entityType, q: p.q }} page={page} pageSize={25} total={result.total} />
      </SectionCard>
    </>
  );
}
