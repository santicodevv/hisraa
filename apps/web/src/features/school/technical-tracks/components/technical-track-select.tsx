"use client";
import { Select } from "@/components/ui/select";
import { NO_TECHNICAL_TRACK, technicalTrackOptions } from "../schemas/technical-enrollment-schemas";
import type { TechnicalAvailabilityState } from "../hooks/use-technical-availability";

/** Select de técnica con el cupo de cada opción («Informática — quedan 7»). Presentacional. */
export function TechnicalTrackSelect({
  id,
  value,
  onValueChange,
  availability,
  currentTrackId = null,
  disabled = false,
  ariaLabel = "Técnica",
  ariaDescribedBy,
}: {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  availability: Pick<TechnicalAvailabilityState, "items" | "status">;
  currentTrackId?: string | null;
  disabled?: boolean;
  ariaLabel?: string;
  ariaDescribedBy?: string;
}) {
  const options = [
    { value: NO_TECHNICAL_TRACK, label: "Sin técnica" },
    ...technicalTrackOptions(availability.items, currentTrackId),
  ];
  return (
    <Select
      id={id}
      value={value}
      options={options}
      onValueChange={onValueChange}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      disabled={disabled || availability.status !== "ready"}
      placeholder={availability.status === "loading" ? "Consultando cupos…" : "Sin técnica"}
      className="w-full"
    />
  );
}

export function technicalAvailabilityHint(status: TechnicalAvailabilityState["status"]) {
  if (status === "loading") return "Consultando los cupos de cada técnica…";
  if (status === "error")
    return "No pudimos consultar los cupos. Cierra y vuelve a abrir el panel.";
  return "Opcional. Cada opción muestra los cupos que quedan en el año de la sección.";
}
