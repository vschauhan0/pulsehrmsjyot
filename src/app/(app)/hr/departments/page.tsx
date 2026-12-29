import { requirePageUser } from "@/lib/auth/session";
import { listDepartments } from "@/services/department.service";
import { listManagers } from "@/services/employee.service";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { DepartmentFormDialog, DeleteDepartmentButton } from "@/components/hr/department-dialogs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Building2 } from "lucide-react";

export const metadata = { title: "Departments" };

export default async function DepartmentsPage() {
  await requirePageUser(["HR_ADMIN"]);
  const [departments, managers] = await Promise.all([listDepartments(), listManagers()]);
  return (
    <>
      <PageHeader title="Department management" description="Departments cannot be deleted while employees are assigned to them." actions={<DepartmentFormDialog managers={managers} />} />
      <SectionCard title={`${departments.length} department(s)`}>
        {departments.length === 0 ? <EmptyState icon={Building2} title="No departments yet" /> : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Department ID</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Assigned Manager</TableHead>
                  <TableHead className="text-right">Employees</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {departments.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="pl-4 font-mono text-xs">{d.code}</TableCell>
                    <TableCell className="font-medium">{d.name}</TableCell>
                    <TableCell className="max-w-xs truncate text-muted-foreground">{d.description ?? "—"}</TableCell>
                    <TableCell>{d.manager ? <span>{d.manager.name} <span className="font-mono text-xs text-muted-foreground">{d.manager.employeeCode}</span></span> : <span className="text-muted-foreground">Unassigned</span>}</TableCell>
                    <TableCell className="text-right tabular-nums">{d.activeMemberCount}<span className="text-muted-foreground"> / {d.memberCount}</span></TableCell>
                    <TableCell><StatusBadge status={d.status} /></TableCell>
                    <TableCell className="pr-4">
                      <div className="flex justify-end gap-1">
                        <DepartmentFormDialog department={{ id: d.id, code: d.code, name: d.name, description: d.description, managerId: d.managerId, status: d.status }} managers={managers} />
                        <DeleteDepartmentButton id={d.id} name={d.name} members={d.memberCount} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </SectionCard>
      <p className="mt-3 text-xs text-muted-foreground">Employees column shows active / total (including deactivated) members.</p>
    </>
  );
}
