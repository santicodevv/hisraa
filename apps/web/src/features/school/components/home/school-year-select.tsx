import { Select } from "@/components/ui/select";
import type { SchoolDashboardYear } from "../../schemas/school-dashboard-types";

export function SchoolYearSelect({
  years,
  value,
  onChange,
}: {
  years: readonly SchoolDashboardYear[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Select
      aria-label="Año escolar del resumen"
      leadingLabel="Año escolar"
      options={years.map((year) => ({ value: year.id, label: year.code }))}
      value={value}
      onValueChange={onChange}
      placeholder="No disponible"
    />
  );
}
