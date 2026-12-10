import { Badge } from "@/components/ui/badge";
import { SchoolYearSelect } from "./school-year-select";
import type { InstitutionStatus } from "@/lib/api/types";
import type { SchoolDashboardYear } from "../../schemas/school-dashboard-types";
export function SchoolHomeHeader({
  name,
  status,
  years,
  year,
  onYearChange,
}: {
  name: string;
  status: InstitutionStatus;
  years: readonly SchoolDashboardYear[];
  year: string;
  onYearChange: (year: string) => void;
}) {
  return (
    <header className="flex flex-wrap items-center gap-4">
      <div className="min-w-0 flex-1">
        <h1 className="text-school-page">Hola, {name.trim().split(/\s+/)[0]}</h1>
        <p className="text-school-secondary text-school-body mt-1.5">
          Esto es lo que sucede en tu colegio. Elige una tarea para continuar.
        </p>
      </div>
      <Badge
        variant={status === "Active" ? "success" : "warning"}
        className="school:gap-2 school:px-3 school:py-1.5 school:text-school-small"
      >
        <span aria-hidden="true" className="size-2 rounded-full bg-current" />
        {status === "Active" ? "Institución activa" : "Institución suspendida"}
      </Badge>
      <SchoolYearSelect years={years} value={year} onChange={onYearChange} />
    </header>
  );
}
