import type { Actor } from "@/types";
import { listDayRows } from "@/services/attendance.service";
import { listEmployeeOptions } from "@/services/employee.service";
import { listDepartments } from "@/services/department.service";
import { listPayrollPeriods } from "@/services/payroll.service";
import { resolveRange } from "@/lib/range";
import { isDateString, formatDate } from "@/lib/time";
import { FilterBar } from "@/components/shared/filter-bar";
import { FilterField, NativeSelect } from "@/components/shared/form-controls";
import { DayStatusField, parseDayStatus } from "@/components/shared/day-status-select";
import { SectionCard } from "@/components/shared/section-card";
import { Pagination } from "@/components/shared/pagination";
import { DayTable } from "@/components/attendance/day-table";
import { Input } from "@/components/ui/input";

const UUID = /^[0-9a-f-]{36}$/i;

/** Shared manager / HR attendance browser with filters, pagination and the regularize action. */
export async function AttendanceBrowser({ actor, params, basePath }: { actor: Actor; params: Record<string, string>; basePath: string }) {
  const isHr = actor.role === "HR_ADMIN";
  const range = resolveRange({
    from: params.from && isDateString(params.from) ? params.from : undefined,
    to: params.to && isDateString(params.to) ? params.to : undefined,
  });
  const page = Math.max(1, Number(params.page) || 1);
  const status = parseDayStatus(params.status);
  const employeeId = params.employeeId && UUID.test(params.employeeId) ? params.employeeId : undefined;
  const departmentId = isHr && params.departmentId && UUID.test(params.departmentId) ? params.departmentId : undefined;
  const pageSize = 25;

  const [result, employees, departments, periods] = await Promise.all([
    listDayRows(actor, { ...range, status, employeeId, departmentId, q: params.q?.slice(0, 100), page, pageSize }),
    listEmployeeOptions(actor),
    isHr ? listDepartments() : Promise.resolve([]),
    listPayrollPeriods(),
  ]);
  const locked = periods.filter((p) => p.status === "LOCKED").map((p) => `${p.year}-${String(p.month).padStart(2, "0")}`);

  return (
    <>
      <FilterBar action={basePath}>
        <FilterField label="Employee">
          <NativeSelect name="employeeId" defaultValue={employeeId ?? ""}>
            <option value="">All employees</option>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.employeeCode} · {e.name}</option>)}
          </NativeSelect>
        </FilterField>
        {isHr && (
          <FilterField label="Department">
            <NativeSelect name="departmentId" defaultValue={departmentId ?? ""}>
              <option value="">All departments</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </NativeSelect>
          </FilterField>
        )}
        <FilterField label="From"><Input type="date" name="from" defaultValue={range.from} className="h-8" /></FilterField>
        <FilterField label="To"><Input type="date" name="to" defaultValue={range.to} className="h-8" /></FilterField>
        <DayStatusField value={status} />
      </FilterBar>
      <SectionCard title={`${result.total} employee-day record(s)`} description={`${formatDate(range.from)} – ${formatDate(range.to)}`}>
        <DayTable rows={result.rows} showEmployee showDepartment={isHr} canRegularize lockedMonths={locked} />
        <Pagination
          basePath={basePath}
          params={{ from: range.from, to: range.to, status, employeeId, departmentId }}
          page={page}
          pageSize={pageSize}
          total={result.total}
        />
      </SectionCard>
    </>
  );
}
