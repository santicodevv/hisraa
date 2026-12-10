import { Select } from "@/components/ui/select";
import type { AcademicState } from "../hooks/use-academic-workspace";
export function AcademicYearFilter({ state: s }: { state: AcademicState }) {
  return (
    <Select
      aria-label="Año escolar"
      leadingLabel="Año escolar"
      value={s.selectedAcademicYearId}
      onValueChange={s.setSelectedAcademicYearId}
      options={s.overview.academicYears.map((year) => ({ value: year.id, label: year.code }))}
      placeholder="No disponible"
    />
  );
}
