"use client";
import { Plus } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolIcon } from "@/components/shared/school-icon";
import { Input } from "@/components/ui/input";
import academic from "../../academic/components/academic.module.css";
import { SchoolPagination } from "../../components/school-pagination";
import { useTechnicalTracks } from "../hooks/use-technical-tracks";
import { TechnicalPlanDialog } from "./technical-plan-dialog";
import { TechnicalTrackFormDialog } from "./technical-track-form-dialog";
import { TechnicalTracksTable } from "./technical-tracks-table";

export function TechnicalTracksWorkspace({
  csrfToken,
  canRead,
  canManage,
  academicYearId = null,
}: {
  csrfToken: string;
  canRead: boolean;
  canManage: boolean;
  /** Año de trabajo del portal: con él la tabla muestra la ocupación por grado. */
  academicYearId?: string | null;
}) {
  const { list, form, plan } = useTechnicalTracks({ csrfToken, canRead, academicYearId });
  const searching = list.search.length > 0;
  return (
    <div className={academic.workspace}>
      <header className={academic.pageHeader}>
        <div className={academic.pageHeaderText}>
          <h1 className={academic.pageTitle}>Técnicas</h1>
          <p className={academic.pageSubtitle}>
            Las técnicas del politécnico: su cupo y los módulos que se imparten en cada grado.
          </p>
        </div>
        {canManage && (
          <div className={academic.headerActions}>
            <button type="button" className={academic.primaryAction} onClick={form.openCreate}>
              <Plus size={16} aria-hidden="true" />
              Nueva técnica
            </button>
          </div>
        )}
      </header>
      <section className={academic.surface}>
        {!canRead ? (
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
            title="Sin permiso para consultar las técnicas"
            description="Tu equipo de administración puede revisar los accesos de tu cuenta."
          />
        ) : (
          <>
            <div className="border-school-border border-b">
              <div className={academic.search}>
                <span>
                  <SchoolIcon name="search" />
                </span>
                <Input
                  aria-label="Buscar técnicas"
                  placeholder="Buscar código o nombre de técnica"
                  value={list.searchInput}
                  onChange={(event) => list.setSearchInput(event.target.value)}
                />
              </div>
            </div>
            {list.status === "error" && (
              <div className="animate-fade-in-up p-4">
                <ProblemAlert
                  problem={{ title: "No se pudieron cargar las técnicas", status: 500 }}
                />
              </div>
            )}
            {list.rows.length === 0 && list.status !== "loading" ? (
              <EmptyState
                variant="school"
                className="animate-fade-in-up flex-1"
                title={searching ? "Sin técnicas coincidentes" : "Aún no hay técnicas"}
                description={
                  searching
                    ? "Prueba otro código o nombre."
                    : "Crea las técnicas del colegio y define qué módulos se imparten en cada grado."
                }
              />
            ) : (
              <TechnicalTracksTable
                rows={list.rows}
                canManage={canManage}
                onEdit={form.openEdit}
                onPlan={(track) => void plan.open(track)}
              />
            )}
            <div className="flex-1" />
            {list.pages > 1 && (
              <SchoolPagination variant="school" {...list} onPage={list.setPage} />
            )}
          </>
        )}
      </section>
      {canManage && <TechnicalTrackFormDialog state={form} />}
      {canManage && <TechnicalPlanDialog state={plan} />}
    </div>
  );
}
