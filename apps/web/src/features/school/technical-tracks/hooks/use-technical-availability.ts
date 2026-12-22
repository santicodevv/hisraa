"use client";
import { useEffect, useState } from "react";
import { fetchTechnicalAvailability } from "../api/technical-enrollment-api";
import type { TechnicalAvailabilityDto } from "../schemas/technical-enrollment-schemas";

type Loaded = { key: string; ok: boolean; items: TechnicalAvailabilityDto[] };

/**
 * Técnicas activas con su cupo para un año y grado (0% JSX). No consulta nada si el módulo está
 * oculto o falta el año o el grado: un colegio sin el módulo nunca llega a pedir la lista.
 */
export function useTechnicalAvailability({
  enabled,
  academicYearId,
  gradeLevelId,
  refreshKey = 0,
}: {
  enabled: boolean;
  academicYearId: string | null | undefined;
  gradeLevelId: string | null | undefined;
  /** Cambiarlo vuelve a consultar (p. ej. tras asignar una técnica y ocupar un cupo). */
  refreshKey?: number;
}) {
  const active = enabled && !!academicYearId && !!gradeLevelId;
  const key = active ? `${academicYearId}:${gradeLevelId}:${refreshKey}` : "";
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!active || !academicYearId || !gradeLevelId) return;
    const controller = new AbortController();
    void fetchTechnicalAvailability(academicYearId, gradeLevelId, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return;
        setLoaded({ key, ok: result.ok, items: result.ok ? result.data : [] });
      },
    );
    return () => controller.abort();
  }, [active, academicYearId, gradeLevelId, key]);

  const current = active && loaded?.key === key ? loaded : null;
  return {
    items: current?.items ?? [],
    status: !active ? "idle" : !current ? "loading" : current.ok ? "ready" : "error",
  } as const;
}
export type TechnicalAvailabilityState = ReturnType<typeof useTechnicalAvailability>;
