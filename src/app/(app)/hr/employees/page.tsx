import Link from "next/link";
import { requirePageUser } from "@/lib/auth/session";
import { listEmployees, listManagers } from "@/services/employee.service";
import { listDepartments } from "@/services/department.service";
import { readParams, type SearchParams } from "@/lib/search-params";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { FilterField, NativeSelect } from "@/components/shared/form-controls";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { EmployeeFormDialog } from "@/components/hr/employee-form-dialog";
import { StatusToggle } from "@/components/hr/status-toggle";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Employees" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function HrEmployeesPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser(["HR_ADMIN"]);
  const p = await readParams(searchParams);
  const page = Math.max(1, Number(p.page) || 1);
  const role = ["EMPLOYEE", "MANAGER", "HR_ADMIN"].includes(p.role) ? (p.role as "EMPLOYEE") : undefined;
  const status = ["ACTIVE", "INACTIVE"].includes(p.status) ? (p.status as "ACTIVE") : undefined;
  const departmentId = p.departmentId && UUID.test(p.departmentId) ? p.departmentId : undefined;
  const [list, departments, managers] = await Promise.all([
    listEmployees(user, { q: p.q?.slice(0, 100), role, status, departmentId, page, pageSize: 20 }),
    listDepartments(),
    listManagers(),
  ]);
  const deptOptions = departments.map((d) => ({ id: d.id, name: d.name, status: d.status }));

  return (
    <>
      <PageHeader title="Employee management" description="Create accounts, assign departments and managers, and activate or deactivate users." actions={<EmployeeFormDialog departments={deptOptions} managers={managers} />} />
      <FilterBar action="/hr/employees">
        <FilterField label="Search" className="sm:min-w-56"><Input name="q" defaultValue={p.q} placeholder="Name, ID, email…" className="h-8" /></FilterField>
        <FilterField label="Department">
          <NativeSelect name="departmentId" defaultValue={departmentId ?? ""}>
            <option value="">All departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </NativeSelect>
        </FilterField>
        <FilterField label="Role">
          <NativeSelect name="role" defaultValue={role ?? ""}>
            <option value="">All roles</option>
            <option value="EMPLOYEE">Employee</option>
            <option value="MANAGER">Manager</option>
            <option value="HR_ADMIN">HR Admin</option>
          </NativeSelect>
        </FilterField>
        <FilterField label="Status">
          <NativeSelect name="status" defaultValue={status ?? ""}>
            <option value="">Any</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </NativeSelect>
        </FilterField>
      </FilterBar>
      <SectionCard title={`${list.total} user(s)`}>
        {list.rows.length === 0 ? <EmptyState title="No users found" description="Try changing the filters." /> : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Employee ID</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Designation</TableHead>
                  <TableHead>Reports to</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.rows.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="pl-4 font-mono text-xs">{e.employeeCode}</TableCell>
                    <TableCell><Link href={`/hr/employees/${e.id}`} className="font-medium hover:text-primary hover:underline">{e.name}</Link><p className="text-xs text-muted-foreground">{e.email}</p></TableCell>
                    <TableCell><StatusBadge status={e.role} /></TableCell>
                    <TableCell className="text-muted-foreground">{e.department?.name ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{e.designation ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{e.manager?.name ?? "—"}</TableCell>
                    <TableCell><StatusBadge status={e.status} /></TableCell>
                    <TableCell className="pr-4">
                      <div className="flex justify-end gap-1">
                        {e.role === "EMPLOYEE" && <Button asChild size="sm" variant="ghost"><Link href={`/hr/employees/${e.id}`}>Attendance</Link></Button>}
                        <EmployeeFormDialog employee={{ id: e.id, employeeCode: e.employeeCode, name: e.name, email: e.email, role: e.role, departmentId: e.departmentId, designation: e.designation, managerId: e.managerId }} departments={deptOptions} managers={managers} />
                        <StatusToggle id={e.id} name={e.name} status={e.status} disabled={e.id === user.id} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <Pagination basePath="/hr/employees" params={{ q: p.q, role, status, departmentId }} page={page} pageSize={20} total={list.total} />
      </SectionCard>
    </>
  );
}
