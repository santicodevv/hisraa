import { Plus, Search } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { useGuardianDirectory } from "../hooks/use-student-directory";
import { linkedGuardianStudents, type GuardianLinkFilter } from "../schemas/student-directory";
import { StudentIcon } from "./student-icon";
import { GuardianDirectoryRow } from "./guardian-directory-row";
import { StudentDirectoryPagination } from "./student-directory-pagination";
import type { ReturnTypeOfStudents } from "../hooks/use-students-workspace";
import type { GuardianDocumentsState } from "../hooks/use-guardian-documents";
import styles from "./students.module.css";

const GUARDIAN_FILTER_OPTIONS: { value: GuardianLinkFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "linked", label: "Con estudiantes" },
  { value: "unlinked", label: "Sin vínculos" },
];

export function GuardianDirectory({
  state: s,
  canCreate = false,
  documents,
}: {
  state: ReturnTypeOfStudents;
  canCreate?: boolean;
  documents?: GuardianDocumentsState;
}) {
  const list = useGuardianDirectory(s.directory.guardians, s.directory.students);
  const hasFilters = Boolean(list.query.trim()) || list.linkFilter !== "all";

  return (
    <section className={styles.directoryView} aria-label="Directorio de responsables">
      <div className={styles.toolbar}>
        <div className={styles.searchField}>
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Buscar responsables"
            placeholder="Buscar por nombre, correo, teléfono o cédula…"
            value={list.query}
            onChange={(event) => list.setQuery(event.target.value)}
            className={styles.searchInput}
          />
        </div>

        <fieldset className={styles.filterGroup}>
          <legend className="sr-only">Filtrar por vínculos</legend>
          {GUARDIAN_FILTER_OPTIONS.map((option) => {
            const active = list.linkFilter === option.value;
            return (
              <label key={option.value} className={styles.filterOption} data-active={active}>
                <input
                  type="radio"
                  name="guardian-link-filter"
                  value={option.value}
                  checked={active}
                  onChange={() => list.setLinkFilter(option.value)}
                  className="sr-only"
                />
                <span>
                  {option.label} ({list.counts[option.value]})
                </span>
              </label>
            );
          })}
        </fieldset>
      </div>

      {!list.total ? (
        <div className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
            icon={<StudentIcon name="empty-guardians" />}
            title={hasFilters ? "Sin responsables coincidentes" : "Aún no hay responsables"}
            description={
              hasFilters
                ? "Prueba otro filtro o cambia el término de búsqueda."
                : "Registra a los padres o tutores para vincularlos a sus hijos."
            }
            action={
              canCreate && !hasFilters ? (
                <button
                  type="button"
                  className={styles.primaryAction}
                  onClick={() => s.toggleDrawer("guardian")}
                >
                  <Plus size={16} aria-hidden="true" />
                  Nuevo responsable
                </button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <ul className={styles.cardList}>
          {list.rows.map((guardian, index) => (
            <GuardianDirectoryRow
              key={guardian.id}
              guardian={guardian}
              students={linkedGuardianStudents(s.directory.students, guardian.id)}
              index={index}
              canCreate={canCreate}
              canReadDocuments={Boolean(documents?.canRead)}
              isPending={s.isPending}
              onEdit={() => s.openEditGuardian(guardian)}
              onOpenDocuments={() => documents?.open(guardian.id, guardian.fullName)}
            />
          ))}
        </ul>
      )}

      {list.total > 0 && (
        <StudentDirectoryPagination
          page={list.page}
          pages={list.pages}
          total={list.total}
          visibleCount={list.rows.length}
          singular="responsable"
          plural="responsables"
          navLabel="Páginas de responsables"
          onPage={list.setPage}
        />
      )}
    </section>
  );
}
