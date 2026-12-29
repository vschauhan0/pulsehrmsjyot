import { NativeSelect, FilterField } from "@/components/shared/form-controls";
import { MONTH_NAMES } from "@/lib/time";

export function MonthYearFields({ month, year, minYear = 2024, maxYear }: { month: number; year: number; minYear?: number; maxYear: number }) {
  const years: number[] = [];
  for (let y = maxYear; y >= minYear; y--) years.push(y);
  return (
    <>
      <FilterField label="Month">
        <NativeSelect name="month" defaultValue={String(month)}>
          {MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </NativeSelect>
      </FilterField>
      <FilterField label="Year">
        <NativeSelect name="year" defaultValue={String(year)}>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </NativeSelect>
      </FilterField>
    </>
  );
}

/** Parse month/year params with fallback to the current business month. */
export function parseMonth(params: Record<string, string>, cur: { year: number; month: number }) {
  const m = Number(params.month);
  const y = Number(params.year);
  return {
    month: Number.isInteger(m) && m >= 1 && m <= 12 ? m : cur.month,
    year: Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : cur.year,
  };
}
