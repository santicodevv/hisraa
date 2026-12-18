import { Select } from "@/components/ui/select";
import type { AcademicState } from "../hooks/use-academic-workspace";
import styles from "./academic.module.css";

export function AcademicYearFilter({ state: s }: { state: AcademicState }) {
  return (
    <Select
      aria-label="Año escolar"
      leadingLabel="Año"
      value={s.selectedAcademicYearId}
      onValueChange={s.setSelectedAcademicYearId}
      options={s.overview.academicYears.map((year) => ({ value: year.id, label: year.code }))}
      placeholder="No disponible"
      className={styles.yearFilterSelect}
    />
  );
}
