import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SectionTutorEntry } from "../hooks/use-section-tutor";

export function SectionTutorSummary({
  entry,
  sectionLabel,
  canManage,
  disabled,
  onManage,
}: {
  entry?: SectionTutorEntry;
  sectionLabel: string;
  canManage: boolean;
  disabled: boolean;
  onManage?: () => void;
}) {
  if (!entry || entry.status === "loading")
    return (
      <p role="status" className="text-school-small text-school-secondary mt-3">
        Consultando tutor…
      </p>
    );
  if (entry.status === "error")
    return (
      <div className="mt-3">
        <p className="text-school-small text-school-secondary" role="status">
          No se pudo consultar el tutor.
        </p>
        {canManage && (
          <Button variant="ghost" size="sm" disabled={disabled || !onManage} onClick={onManage}>
            Consultar tutor
          </Button>
        )}
      </div>
    );
  if (entry.tutor)
    return (
      <div className="mt-3 flex items-center justify-between gap-2">
        <p className="text-school-small min-w-0">
          <span className="text-school-secondary block">Tutor (encargado del curso)</span>
          <span className="mt-1 block font-medium wrap-anywhere">
            {entry.tutor.tutorDisplayName}
          </span>
        </p>
        {canManage && (
          <Button
            variant="ghost"
            size="icon"
            disabled={disabled || !onManage}
            aria-label={`Cambiar docente tutor de ${sectionLabel}`}
            title="Cambiar docente tutor"
            onClick={onManage}
          >
            <Pencil aria-hidden="true" />
          </Button>
        )}
      </div>
    );
  return (
    <div className="mt-3">
      <p className="text-school-small text-school-secondary">Sin tutor asignado</p>
      {canManage && (
        <Button
          className="mt-2"
          variant="outline"
          size="sm"
          disabled={disabled || !onManage}
          onClick={onManage}
        >
          Asignar tutor
        </Button>
      )}
    </div>
  );
}
