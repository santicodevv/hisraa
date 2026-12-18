import { Search } from "lucide-react";
import { Select } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { StudentIcon } from "../../students/components/student-icon";
import {
  REINSCRIPTION_DECISION_TABS,
  type ReinscriptionDecisionFilter,
} from "../schemas/reinscription-schemas";
import type { ReinscriptionsWorkspaceState } from "../hooks/use-reinscriptions-workspace";
import { ReinscriptionPager } from "./reinscription-pager";
import { ReinscriptionRow } from "./reinscription-row";
import styles from "./reinscriptions.module.css";

export function ReinscriptionList({ state: s }: { state: ReinscriptionsWorkspaceState }) {
  const busy = s.isPending;
  const showSections = s.sectionOptions.length > 1;
  return (
    <section
      className={styles.directoryView}
      aria-label="Estudiantes a reinscribir"
      aria-busy={busy}
    >
      <div className={styles.toolbar}>
        <div className={styles.searchField}>
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Buscar estudiantes"
            placeholder="Buscar por nombre o código…"
            value={s.query}
            onChange={(event) => s.setQuery(event.target.value)}
            className={styles.searchInput}
          />
        </div>
        <fieldset className={styles.filterGroup}>
          <legend className="sr-only">Filtrar por decisión</legend>
          {REINSCRIPTION_DECISION_TABS.map((option) => {
            const active = s.decisionFilter === option.value;
            return (
              <label key={option.value} className={styles.filterOption} data-active={active}>
                <input
                  type="radio"
                  name="reinscription-decision"
                  value={option.value}
                  checked={active}
                  onChange={() => s.setDecisionFilter(option.value as ReinscriptionDecisionFilter)}
                  className="sr-only"
                />
                <span>
                  {option.label} ({s.decisionCounts[option.value]})
                </span>
              </label>
            );
          })}
        </fieldset>
        {showSections && (
          <Select
            className={styles.sectionSelect}
            aria-label="Filtrar por curso"
            options={[{ value: "all", label: "Todos los cursos" }, ...s.sectionOptions]}
            value={s.sectionFilter}
            onValueChange={s.setSectionFilter}
          />
        )}
      </div>

      {s.blockMessage && (
        <p className={styles.blockAlert} role="alert">
          {s.blockMessage}
        </p>
      )}

      {!s.filtered.length ? (
        <div className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
            icon={<StudentIcon name="empty-students" />}
            title={
              s.rows.length
                ? "Sin estudiantes coincidentes"
                : "No hay estudiantes en el año que termina"
            }
            description={
              s.rows.length
                ? "Prueba otro filtro o cambia la búsqueda."
                : "Elige otro «Año que termina» para ver a sus estudiantes."
            }
          />
        </div>
      ) : (
        <ul className={styles.cardList} key={s.paged.page}>
          {s.paged.items.map((row, index) => (
            <ReinscriptionRow key={row.sourceEnrollmentId} state={s} row={row} index={index} />
          ))}
        </ul>
      )}

      <ReinscriptionPager
        page={s.paged.page}
        pages={s.paged.pages}
        total={s.paged.total}
        shown={s.paged.items.length}
        label="Páginas de reinscripciones"
        onPage={s.setPage}
      />
    </section>
  );
}
