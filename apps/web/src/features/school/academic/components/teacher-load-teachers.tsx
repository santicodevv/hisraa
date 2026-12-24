import { ArrowLeftRight, ChevronDown, Plus, Search, UserMinus } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolPagination } from "../../components/school-pagination";
import { getInitials } from "../schemas/academic-schemas";
import { assignmentClassTitle, teacherCourses, teacherLoadSummary } from "../schemas/teacher-load";
import { useTechnicalWritable } from "../../modules/technical-module-context";
import type { AcademicState } from "../hooks/use-academic-workspace";
import type { useAcademicAssignmentDirectory } from "../hooks/use-academic-assignment-directory";
import { AcademicIcon } from "./academic-icon";
import academic from "./academic.module.css";
import { SlotActionMenu } from "./slot-action-menu";
import styles from "./teacher-load.module.css";

type Directory = ReturnType<typeof useAcademicAssignmentDirectory>;

export function TeacherLoadTeachers({
  state: s,
  list,
  canManage,
  onGoToCourses,
}: {
  state: AcademicState;
  list: Directory;
  canManage: boolean;
  onGoToCourses: () => void;
}) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const technicalWritable = useTechnicalWritable();
  const rows = list.teachers.rows;
  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const loading = list.teachers.status === "loading";
  const searching = list.query.trim() !== "";

  return (
    <div className={styles.board}>
      <div className={styles.toolbar}>
        <label className={styles.search}>
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            className={styles.searchInput}
            value={list.query}
            onChange={(event) => list.setQuery(event.target.value)}
            placeholder="Buscar docente, materia o curso…"
            aria-label="Buscar docentes por nombre, materia o curso"
          />
        </label>
      </div>

      {list.teachers.status === "error" ? (
        <section className={academic.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
            title="No se pudo cargar la carga docente"
            description="Revisa tu conexión e inténtalo de nuevo."
            action={
              <button
                type="button"
                className={academic.secondaryAction}
                onClick={list.teachers.reload}
              >
                Reintentar
              </button>
            }
          />
        </section>
      ) : list.teachers.status === "ready" && list.teachers.total === 0 ? (
        <section className={academic.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
            icon={searching ? undefined : <AcademicIcon name="empty-teachers" />}
            title={searching ? "Ningún docente coincide" : "Aún no hay docentes asignados"}
            description={
              searching
                ? "Prueba con otro nombre, materia o curso."
                : "Asigna docentes desde la pestaña Por curso para ver aquí su carga."
            }
            action={
              <button
                type="button"
                className={academic.secondaryAction}
                onClick={searching ? () => list.setQuery("") : onGoToCourses}
              >
                {searching ? "Limpiar búsqueda" : "Ir a Por curso"}
              </button>
            }
          />
        </section>
      ) : (
        <section className={styles.table} aria-busy={loading} aria-label="Docentes y su carga">
          <div className={styles.tableHead} aria-hidden="true">
            <span>Docente</span>
            <span className={styles.num}>Materias</span>
            <span className={styles.num}>Cursos</span>
            <span className={styles.wide}>Da clases en</span>
            <span />
          </div>
          <ul className={styles.tableBody}>
            {rows.map((group, index) => {
              const courses = teacherCourses(group.assignments);
              const open = expanded.has(group.teacherMembershipId);
              const panelId = `teacher-load-${group.teacherMembershipId}`;
              return (
                <li
                  key={group.teacherMembershipId}
                  className={styles.tableRow}
                  data-open={open}
                  style={{ animationDelay: `${Math.min(index, 10) * 18}ms` }}
                >
                  <button
                    type="button"
                    className={styles.rowButton}
                    aria-expanded={open}
                    aria-controls={panelId}
                    onClick={() => toggle(group.teacherMembershipId)}
                  >
                    <span className={styles.teacherLine}>
                      <span className={styles.avatar} aria-hidden="true">
                        {getInitials(group.teacherDisplayName)}
                      </span>
                      <span className={styles.teacherText}>
                        <span className={styles.teacherName}>{group.teacherDisplayName}</span>
                        <span className={styles.teacherMetaMobile}>
                          {teacherLoadSummary(group.assignments)}
                        </span>
                      </span>
                    </span>
                    <span className={styles.num}>{group.assignments.length}</span>
                    <span className={styles.num}>{courses.length}</span>
                    <span className={styles.wide}>
                      <span className={styles.chips}>
                        {courses.slice(0, 3).map((course) => (
                          <span key={course.classId} className={styles.chip}>
                            {course.title}
                          </span>
                        ))}
                        {courses.length > 3 && (
                          <span className={styles.chip} data-tone="more">
                            +{courses.length - 3}
                          </span>
                        )}
                      </span>
                    </span>
                    <ChevronDown size={16} className={styles.chevron} aria-hidden="true" />
                  </button>

                  <div id={panelId} className={styles.rowPanel} inert={!open}>
                    <div className={styles.rowPanelInner}>
                      <ul className={styles.rowSubjects}>
                        {group.assignments.map((item) => {
                          const title = assignmentClassTitle(item);
                          const editable =
                            canManage && (!item.technicalGroupId || technicalWritable);
                          const where = `${item.subjectName} de ${title}`;
                          return (
                            <li key={item.id} className={styles.rowSubject}>
                              <span className={styles.slotSubject}>
                                {item.subjectName}
                                <span className={styles.tag}>{title}</span>
                              </span>
                              {editable && (
                                <SlotActionMenu
                                  label={`Opciones de ${where}`}
                                  items={[
                                    {
                                      key: "change",
                                      label: "Cambiar docente",
                                      icon: <ArrowLeftRight size={15} aria-hidden="true" />,
                                      disabled: s.isPending || s.teacherChange.isSaving,
                                      onSelect: () =>
                                        s.teacherChange.request({
                                          id: item.id,
                                          label: where,
                                          currentTeacherName: group.teacherDisplayName,
                                          currentTeacherMembershipId: item.teacherMembershipId,
                                        }),
                                    },
                                    {
                                      key: "remove",
                                      label: "Retirar docente",
                                      icon: <UserMinus size={15} aria-hidden="true" />,
                                      danger: true,
                                      disabled: s.isPending || s.deletion.isDeleting,
                                      onSelect: () =>
                                        s.deletion.request({
                                          kind: "assignment",
                                          id: item.id,
                                          label: `${where} a ${group.teacherDisplayName}`,
                                        }),
                                    },
                                  ]}
                                />
                              )}
                            </li>
                          );
                        })}
                      </ul>
                      {canManage && (
                        <button
                          type="button"
                          className={styles.assign}
                          onClick={() => {
                            s.assignmentForm.setValue(
                              "teacherMembershipId",
                              group.teacherMembershipId,
                            );
                            s.toggleDrawer("assignment");
                          }}
                        >
                          <Plus size={14} aria-hidden="true" />
                          Asignar materia a {group.teacherDisplayName.split(" ")[0]}
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {list.teachers.pages > 1 && (
            <SchoolPagination
              variant="school"
              page={list.teachers.page}
              pages={list.teachers.pages}
              total={list.teachers.total}
              onPage={list.teachers.setPage}
            />
          )}
        </section>
      )}
    </div>
  );
}
