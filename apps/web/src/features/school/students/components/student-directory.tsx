import { Plus, Search } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { useStudentDirectory } from "../hooks/use-student-directory";
import { summarizeStudentDirectory } from "../schemas/student-directory";
import { studentProfileHref } from "../student-navigation";
import { StudentIcon } from "./student-icon";
import { StudentDirectoryPagination } from "./student-directory-pagination";
import { StudentDirectoryRow } from "./student-directory-row";
import type { ReturnTypeOfStudents, StudentStatusFilter } from "../hooks/use-students-workspace";
import { useTechnicalHidden } from "../../modules/technical-module-context";
import styles from "./students.module.css";

export function StudentDirectory({
  state: s,
  canCreate = false,
}: {
  state: ReturnTypeOfStudents;
  canCreate?: boolean;
}) {
  const technicalHidden = useTechnicalHidden();
  const list = useStudentDirectory(s.filteredStudents);
  const counts = summarizeStudentDirectory(s.directory.students);
  const href = (id: string) =>
    studentProfileHref(id, s.studentSearchQuery, s.studentStatusFilter, list.page);

  const filterOptions: readonly { value: StudentStatusFilter; label: string }[] = [
    { value: "all", label: `Todos (${counts.all})` },
    { value: "active", label: `Activos (${counts.active})` },
    { value: "unassigned", label: `Sin matrícula (${counts.unassigned})` },
    { value: "inactive", label: `Inactivos (${counts.inactive})` },
    ...(technicalHidden
      ? []
      : [{ value: "no-track" as const, label: `Sin técnica (${counts.withoutTrack})` }]),
  ];

  function handleStatusChange(nextStatus: StudentStatusFilter) {
    s.setStudentStatusFilter(nextStatus);
    list.setPage(1);
  }

  return (
    <section className={styles.directoryView} aria-label="Directorio de estudiantes">
      <div className={styles.toolbar}>
        <div className={styles.searchField}>
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Buscar estudiantes"
            placeholder="Buscar por nombre o matrícula…"
            value={s.studentSearchQuery}
            onChange={(event) => {
              s.setStudentSearchQuery(event.target.value);
              list.setPage(1);
            }}
            className={styles.searchInput}
          />
        </div>

        <fieldset className={styles.filterGroup}>
          <legend className="sr-only">Filtrar estudiantes por estado</legend>
          {filterOptions.map((option) => {
            const active = s.studentStatusFilter === option.value;
            return (
              <label key={option.value} className={styles.filterOption} data-active={active}>
                <input
                  type="radio"
                  name="student-status-filter"
                  value={option.value}
                  checked={active}
                  onChange={() => handleStatusChange(option.value)}
                  className="sr-only"
                />
                <span>{option.label}</span>
              </label>
            );
          })}
        </fieldset>
      </div>

      {!list.total ? (
        <div className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="flex-1"
            icon={<StudentIcon name="empty-students" />}
            title="Sin estudiantes coincidentes"
            description="Prueba otra búsqueda o crea el primer expediente."
            action={
              canCreate ? (
                <button
                  type="button"
                  className={styles.primaryAction}
                  onClick={() => s.toggleDrawer("student")}
                >
                  <Plus size={16} aria-hidden="true" />
                  Crear primer expediente
                </button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <ul className={styles.cardList}>
          {list.rows.map((student, index) => (
            <StudentDirectoryRow
              key={student.id}
              student={student}
              href={href(student.id)}
              index={index}
              canEdit={canCreate}
              onEdit={() => s.openEditStudent(student)}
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
          onPage={list.setPage}
        />
      )}
    </section>
  );
}
