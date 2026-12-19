import { CircleAlert, CircleCheck, Search } from "lucide-react";
import { useMemo } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolPagination } from "../../components/school-pagination";
import { selectAcademicTeachers, type AcademicMember } from "../schemas/academic-view";
import { TEACHER_LOAD_FILTERS, describeBoard } from "../schemas/teacher-load";
import { useTeacherLoadBoard } from "../hooks/use-teacher-load-board";
import type { AcademicState } from "../hooks/use-academic-workspace";
import { AcademicIcon } from "./academic-icon";
import { GradePlanDialog } from "./grade-plan-dialog";
import { TeacherLoadCourseList } from "./teacher-load-course-list";
import { TeacherLoadCoursePanel } from "./teacher-load-course-panel";
import academic from "./academic.module.css";
import styles from "./teacher-load.module.css";

export function TeacherLoadBoard({
  state: s,
  canManage,
  csrfToken,
  members,
}: {
  state: AcademicState;
  canManage: boolean;
  csrfToken: string;
  members: readonly AcademicMember[];
}) {
  const board = useTeacherLoadBoard({
    csrfToken,
    academicYearId: s.selectedAcademicYearId === "all" ? undefined : s.selectedAcademicYearId,
    refreshKey: s.overview.teacherAssignments,
    onAssignmentsChanged: s.refreshOverview,
  });
  const teachers = useMemo(
    () =>
      selectAcademicTeachers([...members]).map((member) => ({
        value: member.membershipId,
        label: member.displayName,
      })),
    [members],
  );
  const data = board.board;
  const summary = data ? describeBoard(data) : null;
  const filtering = board.search.trim() !== "" || board.status !== "all";

  return (
    <div className={styles.board}>
      <div className={styles.toolbar}>
        <label className={styles.search}>
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            className={styles.searchInput}
            value={board.search}
            onChange={(event) => board.setSearch(event.target.value)}
            placeholder="Buscar curso, materia o docente…"
            aria-label="Buscar cursos por grado, materia o docente"
          />
        </label>
        <fieldset className={academic.filterGroup}>
          <legend className="sr-only">Filtrar cursos</legend>
          {TEACHER_LOAD_FILTERS.map((filter) => (
            <label
              key={filter.value}
              className={academic.filterOption}
              data-active={board.status === filter.value}
            >
              <input
                type="radio"
                className="sr-only"
                name="teacher-load-status"
                value={filter.value}
                checked={board.status === filter.value}
                onChange={() => board.setStatus(filter.value)}
              />
              <span>{filter.label}</span>
            </label>
          ))}
        </fieldset>
      </div>

      {summary && (
        <p className={styles.summary} data-tone={summary.tone} role="status">
          {summary.tone === "success" ? (
            <CircleCheck size={16} aria-hidden="true" />
          ) : (
            <CircleAlert size={16} aria-hidden="true" />
          )}
          <span>{summary.text}</span>
          {data?.academicYearCode && (
            <span className={styles.summaryYear}>
              {data.academicYearCode}
              {data.yearClosed ? " · cerrado" : ""}
            </span>
          )}
        </p>
      )}

      {board.loadStatus === "error" && !data ? (
        <section className={academic.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
            title="No se pudo cargar la carga docente"
            description="Revisa tu conexión e inténtalo de nuevo."
            action={
              <button type="button" className={academic.secondaryAction} onClick={board.reload}>
                Reintentar
              </button>
            }
          />
        </section>
      ) : data && data.sectionsCount === 0 ? (
        <section className={academic.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
            icon={<AcademicIcon name="empty-teachers" />}
            title="Este año todavía no tiene cursos"
            description="Crea los cursos en Grados y secciones para asignarles docentes."
          />
        </section>
      ) : data && data.total === 0 && filtering ? (
        <section className={academic.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
            title="Ningún curso coincide"
            description="Prueba con otro grado, materia o docente, o cambia el filtro."
            action={
              <button
                type="button"
                className={academic.secondaryAction}
                onClick={() => {
                  board.setSearch("");
                  board.setStatus("all");
                }}
              >
                Ver todos los cursos
              </button>
            }
          />
        </section>
      ) : (
        <div className={styles.layout}>
          <div>
            <TeacherLoadCourseList
              items={board.items}
              selectedId={board.selected?.sectionId ?? null}
              busy={board.loadStatus === "loading"}
              onSelect={board.select}
            />
            {board.pages > 1 && (
              <SchoolPagination
                variant="school"
                page={board.page}
                pages={board.pages}
                total={data?.total ?? 0}
                onPage={board.setPage}
              />
            )}
          </div>
          {board.selected && (
            <TeacherLoadCoursePanel
              section={board.selected}
              board={board}
              state={s}
              teachers={teachers}
              canManage={canManage}
            />
          )}
        </div>
      )}

      {board.plan && <GradePlanDialog board={board} subjects={s.overview.subjects} />}
    </div>
  );
}
