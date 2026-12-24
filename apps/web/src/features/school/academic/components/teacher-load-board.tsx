import { EmptyState } from "@/components/shared/empty-state";
import { SchoolPagination } from "../../components/school-pagination";
import { describeBoard, sectionTitle } from "../schemas/teacher-load";
import { useTeacherLoadBoard } from "../hooks/use-teacher-load-board";
import type { AcademicState } from "../hooks/use-academic-workspace";
import { AcademicIcon } from "./academic-icon";
import { GradePlanDialog } from "./grade-plan-dialog";
import { LoadBoardHeader } from "./load-board-header";
import { TeacherLoadCourseList } from "./teacher-load-course-list";
import { TeacherLoadCoursePanel } from "./teacher-load-course-panel";
import academic from "./academic.module.css";
import styles from "./teacher-load.module.css";

export function TeacherLoadBoard({
  state: s,
  canManage,
  csrfToken,
  teachers,
}: {
  state: AcademicState;
  canManage: boolean;
  csrfToken: string;
  teachers: ReadonlyArray<{ value: string; label: string }>;
}) {
  const board = useTeacherLoadBoard({
    csrfToken,
    academicYearId: s.selectedAcademicYearId === "all" ? undefined : s.selectedAcademicYearId,
    refreshKey: s.overview.teacherAssignments,
    onAssignmentsChanged: s.refreshOverview,
  });
  const data = board.board;

  return (
    <div className={styles.board}>
      <LoadBoardHeader
        name="teacher-load-status"
        filters={board}
        placeholder="Buscar curso, materia o docente…"
        searchLabel="Buscar cursos por grado, materia o docente"
        legend="Filtrar cursos"
        summary={data ? describeBoard(data) : null}
        year={data ? { code: data.academicYearCode, closed: data.yearClosed } : null}
      />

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
      ) : data && data.total === 0 && board.filtering ? (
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
                onClick={board.clearFilters}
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
              label="Cursos del año"
              items={board.items}
              getId={(section) => section.sectionId}
              getTitle={sectionTitle}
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
