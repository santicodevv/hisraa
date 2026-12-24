import Link from "next/link";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolPagination } from "../../components/school-pagination";
import { useTechnicalWritable } from "../../modules/technical-module-context";
import {
  describeTechnicalBoard,
  technicalCoverageSentence,
  technicalGroupKey,
  technicalGroupTitle,
} from "../schemas/teacher-load";
import { useTechnicalLoadBoard } from "../hooks/use-technical-load-board";
import type { AcademicState } from "../hooks/use-academic-workspace";
import { AcademicIcon } from "./academic-icon";
import { LoadBoardHeader } from "./load-board-header";
import { TeacherLoadCourseList } from "./teacher-load-course-list";
import { TeacherLoadSlot } from "./teacher-load-slot";
import academic from "./academic.module.css";
import styles from "./teacher-load.module.css";

/** Carga docente de las técnicas. Solo se monta con el módulo de técnicas activo. */
export function TechnicalLoadBoard({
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
  const board = useTechnicalLoadBoard({
    csrfToken,
    academicYearId: s.selectedAcademicYearId === "all" ? undefined : s.selectedAcademicYearId,
    refreshKey: s.overview.teacherAssignments,
    onAssignmentsChanged: s.refreshOverview,
  });
  // En solo lectura la carga técnica se consulta, pero no se cambia.
  const manage = useTechnicalWritable() && canManage;
  const data = board.board;
  const group = board.selected;
  const title = group ? technicalGroupTitle(group) : "";

  return (
    <div className={styles.board}>
      <LoadBoardHeader
        name="technical-load-status"
        filters={board}
        placeholder="Buscar técnica, módulo o docente…"
        searchLabel="Buscar clases técnicas por técnica, grado, módulo o docente"
        legend="Filtrar clases técnicas"
        summary={data ? describeTechnicalBoard(data) : null}
        year={data ? { code: data.academicYearCode, closed: data.yearClosed } : null}
      />

      {board.loadStatus === "error" && !data ? (
        <section className={academic.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
            title="No se pudo cargar la carga de las técnicas"
            description="Revisa tu conexión e inténtalo de nuevo."
            action={
              <button type="button" className={academic.secondaryAction} onClick={board.reload}>
                Reintentar
              </button>
            }
          />
        </section>
      ) : data && data.groupsCount === 0 ? (
        <section className={academic.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
            icon={<AcademicIcon name="empty-teachers" />}
            title="Este año todavía no tiene clases técnicas"
            description="Aparecen cuando una técnica tiene módulos en su plan y el grado tiene cursos este año."
            action={
              <Link href="/academic/technical-tracks" className={academic.secondaryAction}>
                Ir a Técnicas
              </Link>
            }
          />
        </section>
      ) : data && data.total === 0 && board.filtering ? (
        <section className={academic.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
            title="Ninguna clase técnica coincide"
            description="Prueba con otra técnica, módulo o docente, o cambia el filtro."
            action={
              <button
                type="button"
                className={academic.secondaryAction}
                onClick={board.clearFilters}
              >
                Ver todas las técnicas
              </button>
            }
          />
        </section>
      ) : (
        <div className={styles.layout}>
          <div>
            <TeacherLoadCourseList
              label="Clases técnicas del año"
              items={board.items}
              getId={technicalGroupKey}
              getTitle={technicalGroupTitle}
              selectedId={group ? technicalGroupKey(group) : null}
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
          {group && (
            <section
              className={styles.panel}
              aria-label={`Módulos de ${title}`}
              aria-busy={board.loadStatus === "loading"}
            >
              <header className={styles.panelHead}>
                <div>
                  <h2 className={styles.panelTitle}>{title}</h2>
                  <p className={styles.panelMeta}>
                    {group.studentsCount} {group.studentsCount === 1 ? "estudiante" : "estudiantes"}{" "}
                    de todas las secciones
                    {!group.isTrackActive && " · Técnica inactiva"}
                  </p>
                </div>
                <div className={styles.panelSide}>
                  <span className={styles.coverage}>{technicalCoverageSentence(group)}</span>
                </div>
              </header>
              <div className={styles.panelBody} key={technicalGroupKey(group)}>
                {group.slots.length === 0 ? (
                  <div className={styles.panelEmpty}>
                    <strong>{title} todavía no tiene módulos</strong>
                    <span>Elige los módulos de este grado en el plan de la técnica.</span>
                    <Link href="/academic/technical-tracks" className={styles.assign}>
                      Ir a Técnicas
                    </Link>
                  </div>
                ) : (
                  <ul className={styles.slots}>
                    {group.slots.map((slot, index) => (
                      <TeacherLoadSlot
                        key={slot.subjectId}
                        target={{ id: technicalGroupKey(group), title }}
                        slot={slot}
                        index={index}
                        board={board}
                        state={s}
                        teachers={teachers}
                        canManage={manage && (group.isTrackActive || slot.assignmentId !== null)}
                        showTechnicalTag={false}
                        onAssign={(teacherId) => void board.assignTeacher(group, slot, teacherId)}
                      />
                    ))}
                  </ul>
                )}
                {group.slots.some((slot) => !slot.inPlan) && (
                  <p className={styles.offPlanNote}>
                    Los módulos «Fuera del plan» tienen docente pero ya no están en el plan de la
                    técnica. Agrégalos al plan o retira al docente.
                  </p>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
