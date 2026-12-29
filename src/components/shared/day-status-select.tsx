import { NativeSelect, FilterField } from "./form-controls";

export const DAY_STATUS_OPTIONS = [
  ["COMPLETE", "Complete"],
  ["INCOMPLETE", "Incomplete"],
  ["REGULARIZED", "Regularized"],
  ["PENDING_REVIEW", "Pending Review"],
  ["IN_PROGRESS", "In Progress"],
] as const;

export function DayStatusField({ value }: { value?: string }) {
  return (
    <FilterField label="Status">
      <NativeSelect name="status" defaultValue={value ?? ""}>
        <option value="">All statuses</option>
        {DAY_STATUS_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </NativeSelect>
    </FilterField>
  );
}

export function parseDayStatus(v?: string) {
  return DAY_STATUS_OPTIONS.some(([k]) => k === v) ? (v as (typeof DAY_STATUS_OPTIONS)[number][0]) : undefined;
}
