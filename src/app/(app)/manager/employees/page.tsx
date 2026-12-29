import Link from "next/link";
import { requirePageUser } from "@/lib/auth/session";
import { listEmployees } from "@/services/employee.service";
import { dashboardStats } from "@/services/dashboard.service";
import { readParams, type SearchParams } from "@/lib/search-params";
import { formatMinutes } from "@/lib/time";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { FilterField } from "@/components/shared/form-controls";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Department Employees" };

export default async function ManagerEmployeesPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser(["MANAGER"]);
  const p = await readParams(searchParams);
  const [list, stats] = await Promise.all([
    listEmployees(user, { q: p.q?.slice(0, 100), page: 1, pageSize: 100 }),
    dashboardStats(user),
  ]);
  const byId = new Map(stats.employeeHours.map((e) => [e.employeeId, e]));

  return (
    <>
      <PageHeader title="Department employees" description={`Employees in ${user.departmentName ?? "your department"}`} />
      <FilterBar action="/manager/employees">
        <FilterField label="Search" className="sm:min-w-64"><Input name="q" defaultValue={p.q} placeholder="Name, ID, email or designation" className="h-8" /></FilterField>
      </FilterBar>
      <SectionCard title={`${list.total} employee(s)`}>
        {list.rows.length === 0 ? <EmptyState title="No employees found" /> : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Employee ID</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Designation</TableHead>
                  <TableHead>Account</TableHead>
                  <TableHead>Today</TableHead>
                  <TableHead className="text-right">Present Days (month)</TableHead>
                  <TableHead className="text-right">Worked (month)</TableHead>
                  <TableHead className="pr-4 text-right">Attendance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.rows.map((e) => {
                  const st = byId.get(e.id);
                  return (
                    <TableRow key={e.id}>
                      <TableCell className="pl-4 font-mono text-xs">{e.employeeCode}</TableCell>
                      <TableCell><p className="font-medium">{e.name}</p><p className="text-xs text-muted-foreground">{e.email}</p></TableCell>
                      <TableCell className="text-muted-foreground">{e.designation ?? "—"}</TableCell>
                      <TableCell><StatusBadge status={e.status} /></TableCell>
                      <TableCell>{st?.today ? <StatusBadge status={st.today.status} /> : <span className="text-xs text-muted-foreground">Not checked in</span>}</TableCell>
                      <TableCell className="text-right tabular-nums">{st?.presentDays ?? 0}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMinutes((st?.hours ?? 0) * 60)}</TableCell>
                      <TableCell className="pr-4 text-right">
                        <Button asChild size="sm" variant="outline"><Link href={`/manager/attendance?employeeId=${e.id}`}>View logs</Link></Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </SectionCard>
    </>
  );
}
