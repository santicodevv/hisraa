import { CalendarDays } from "lucide-react";
import { Select } from "@/components/ui/select";
import type { SchoolDashboardYear } from "../../schemas/school-dashboard-types";
import styles from "./school-home.module.css";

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
    <div className={styles.year}>
      <CalendarDays size={16} aria-hidden="true" />
      <Select
        aria-label="Año escolar del resumen"
        options={years.map((year) => ({ value: year.id, label: year.code }))}
        value={value}
        onValueChange={onChange}
        placeholder="Sin año escolar"
        className={styles.yearButton}
      />
    </div>
  );
}
