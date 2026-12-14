import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolIcon } from "@/components/shared/school-icon";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SchoolPagination } from "../../components/school-pagination";
import {
  Table,
  TableHeader,
  TableHead,
  TableRow,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import { getInitials } from "../schemas/academic-schemas";
import { AcademicYearFilter } from "./academic-filters";
import { AcademicIcon } from "./academic-icon";
import type { AcademicState } from "../hooks/use-academic-workspace";
import { useAcademicAssignmentDirectory } from "../hooks/use-academic-assignment-directory";
import styles from "./academic.module.css";
export function AcademicAssignmentsDirectory({
  state: s,
  canManage,
}: {
  state: AcademicState;
  canManage: boolean;
}) {
  const list = useAcademicAssignmentDirectory(s);
  return (
    <>
      <div className={styles.filters}>
        <div className={styles.toolbarSearch}>
          <span aria-hidden="true">
            <SchoolIcon name="search" />
          </span>
          <Input
            type="search"
            value={list.query}
            onChange={(event) => list.setQuery(event.target.value)}
            placeholder="Buscar docente, materia o sección…"
            aria-label="Buscar asignaciones por docente, materia o sección"
          />
        </div>
        <AcademicYearFilter state={{ ...s, setSelectedAcademicYearId: list.setAcademicYear }} />
        {s.filteredAssignments.length > 0 && (
          <SegmentedControl
            name="assignment-view"
            label="Agrupación de carga docente"
            options={[
              { value: "section", label: "Por sección" },
              { value: "teacher", label: "Por docente" },
            ]}
            value={s.assignmentView}
            onValueChange={list.setView}
          />
        )}
      </div>
      {!s.filteredAssignments.length ? (
        <section className={styles.surface}>
          <EmptyState
            variant="school"
            icon={<AcademicIcon name="empty-teachers" />}
            title="Aún no hay docentes asignados"
            description="Asigna un docente a una materia y sección para que pueda pasar lista y registrar notas."
            action={
              canManage ? (
                <Button onClick={() => s.toggleDrawer("assignment")}>
                  <SchoolIcon name="plus" />
                  Asignar docente
                </Button>
              ) : undefined
            }
          />
        </section>
      ) : !list.hasResults ? (
        <section className={styles.surface}>
          <EmptyState
            variant="school"
            title="Sin resultados para esta búsqueda"
            description="Prueba con otro docente, materia o sección."
            action={
              <Button variant="outline" onClick={() => list.setQuery("")}>
                Limpiar búsqueda
              </Button>
            }
          />
        </section>
      ) : list.pagination.status === "error" ? (
        <section className={styles.surface}>
          <EmptyState
            variant="school"
            title="No se pudo cargar la carga docente"
            description="Revisa tu conexión e inténtalo de nuevo."
            action={
              <Button variant="outline" onClick={list.pagination.reload}>
                Reintentar
              </Button>
            }
          />
        </section>
      ) : s.assignmentView === "teacher" ? (
        <div className="flex flex-col gap-3" aria-busy={list.teachers.status === "loading"}>
          {list.teachers.rows.map((group) => (
            <section
              className="bg-school-surface rounded-school-card overflow-hidden"
              key={group.teacherMembershipId}
            >
              <header className={styles.teacherHeader}>
                <span aria-hidden="true" className={styles.teacherAvatar}>
                  {getInitials(group.teacherDisplayName)}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-school-body font-semibold">{group.teacherDisplayName}</h2>
                  <p className="text-school-label text-school-secondary mt-1">
                    {group.assignments.length} asignaciones
                  </p>
                </div>
                {canManage && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      s.assignmentForm.setValue("teacherMembershipId", group.teacherMembershipId);
                      s.toggleDrawer("assignment");
                    }}
                  >
                    <AcademicIcon name="plus-dark-small" />
                    Asignar materia
                  </Button>
                )}
              </header>
              {group.assignments.map((item) => (
                <div key={item.id} className={styles.teacherAssignment}>
                  <p className="font-semibold">{item.subjectName}</p>
                  <p className="text-school-secondary">
                    {item.gradeLevelName} {item.sectionCode}
                  </p>
                  {canManage && (
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={s.isPending || s.teacherChange.isSaving}
                        aria-label={`Cambiar docente de ${item.subjectName} en ${item.gradeLevelName} ${item.sectionCode}`}
                        onClick={() =>
                          s.teacherChange.request({
                            id: item.id,
                            label: `${item.subjectName} de ${item.gradeLevelName} ${item.sectionCode} (hoy: ${group.teacherDisplayName})`,
                            currentTeacherMembershipId: item.teacherMembershipId,
                          })
                        }
                      >
                        Cambiar docente
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={s.isPending || s.deletion.isDeleting}
                        aria-label={`Retirar ${item.subjectName} de ${item.gradeLevelName} ${item.sectionCode} a ${group.teacherDisplayName}`}
                        onClick={() =>
                          s.deletion.request({
                            kind: "assignment",
                            id: item.id,
                            label: `${item.subjectName} de ${item.gradeLevelName} ${item.sectionCode} a ${group.teacherDisplayName}`,
                          })
                        }
                      >
                        Retirar
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </section>
          ))}
        </div>
      ) : (
        <section className="bg-school-surface rounded-school-card overflow-hidden">
          <div className="hidden md:block">
            <Table className={styles.table}>
              <TableHeader className="school:bg-school-surface school:border-t-0">
                <TableRow>
                  <TableHead>Sección</TableHead>
                  <TableHead>Materia</TableHead>
                  <TableHead>Docente</TableHead>
                  {canManage && <TableHead className="w-0" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.assignments.rows.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-semibold">
                      {item.gradeLevelName} {item.sectionCode}
                    </TableCell>
                    <TableCell>{item.subjectName}</TableCell>
                    <TableCell>{item.teacherDisplayName}</TableCell>
                    {canManage && (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={s.isPending || s.teacherChange.isSaving}
                            aria-label={`Cambiar docente de ${item.subjectName} en ${item.gradeLevelName} ${item.sectionCode}`}
                            onClick={() =>
                              s.teacherChange.request({
                                id: item.id,
                                label: `${item.subjectName} de ${item.gradeLevelName} ${item.sectionCode} (hoy: ${item.teacherDisplayName})`,
                                currentTeacherMembershipId: item.teacherMembershipId,
                              })
                            }
                          >
                            Cambiar docente
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={s.isPending || s.deletion.isDeleting}
                            aria-label={`Retirar ${item.subjectName} de ${item.gradeLevelName} ${item.sectionCode} a ${item.teacherDisplayName}`}
                            onClick={() =>
                              s.deletion.request({
                                kind: "assignment",
                                id: item.id,
                                label: `${item.subjectName} de ${item.gradeLevelName} ${item.sectionCode} a ${item.teacherDisplayName}`,
                              })
                            }
                          >
                            Retirar
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul className="divide-school-border divide-y md:hidden">
            {list.assignments.rows.map((item) => (
              <li className="space-y-1 p-5" key={item.id}>
                <p className="text-school-body font-semibold">{item.subjectName}</p>
                <p className="text-school-small">
                  {item.gradeLevelName} {item.sectionCode}
                </p>
                <p className="text-school-small text-school-secondary">{item.teacherDisplayName}</p>
                {canManage && (
                  <div className="pt-2">
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={s.isPending || s.teacherChange.isSaving}
                        aria-label={`Cambiar docente de ${item.subjectName} en ${item.gradeLevelName} ${item.sectionCode}`}
                        onClick={() =>
                          s.teacherChange.request({
                            id: item.id,
                            label: `${item.subjectName} de ${item.gradeLevelName} ${item.sectionCode} (hoy: ${item.teacherDisplayName})`,
                            currentTeacherMembershipId: item.teacherMembershipId,
                          })
                        }
                      >
                        Cambiar docente
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={s.isPending || s.deletion.isDeleting}
                        aria-label={`Retirar ${item.subjectName} de ${item.gradeLevelName} ${item.sectionCode} a ${item.teacherDisplayName}`}
                        onClick={() =>
                          s.deletion.request({
                            kind: "assignment",
                            id: item.id,
                            label: `${item.subjectName} de ${item.gradeLevelName} ${item.sectionCode} a ${item.teacherDisplayName}`,
                          })
                        }
                      >
                        Retirar
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {list.pagination.pages > 1 && (
        <SchoolPagination variant="school" {...list.pagination} onPage={list.pagination.setPage} />
      )}
    </>
  );
}
