"use client";
import { Plus, RefreshCw } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { ProblemAlert } from "@/components/api/problem-alert";
import { useUnsavedChanges } from "@/features/platform/hooks/use-unsaved-changes";
import { useAcademicWorkspace, type AcademicDrawerKind } from "../hooks/use-academic-workspace";
import { AcademicDirectory } from "./academic-directory";
import { AcademicRecordForm } from "./academic-record-form";
import { AcademicYearConfirmation } from "./academic-year-confirmation";
import { AcademicPrepareNextYear } from "./academic-prepare-next-year";
import { usePrepareNextYear } from "../hooks/use-prepare-next-year";
import { AcademicDeleteConfirmation } from "./academic-delete-confirmation";
import { AssignmentTeacherChangeDialog } from "./assignment-teacher-change-dialog";
import { SectionTutorPanel } from "./section-tutor-panel";
import { AcademicPeriodsPanel } from "./academic-periods-panel";
import { useSectionTutor } from "../hooks/use-section-tutor";
import { useAcademicPeriods } from "../hooks/use-academic-periods";
import type { AcademicMember, AcademicSectionCapacity } from "../schemas/academic-view";
import type { AcademicStructureOverviewDto, ProblemDetails } from "@/lib/api/types";
import styles from "./academic.module.css";
import loadStyles from "./teacher-load.module.css";
interface Props {
  path?: string[];
  initialOverview: AcademicStructureOverviewDto;
  initialProblem: ProblemDetails | null;
  csrfToken: string;
  members: AcademicMember[];
  canReadAcademic: boolean;
  canManageAcademic: boolean;
  overviewAvailable: boolean;
  canReadMembers: boolean;
  membersAvailable: boolean;
  canReadEnrollments: boolean;
  initialSectionCapacities: AcademicSectionCapacity[] | null;
  workingYearId?: string | null;
}
const views: Record<
  string,
  { title: string; description: string; create: string; kind: Exclude<AcademicDrawerKind, null> }
> = {
  years: {
    title: "Años escolares",
    description: "Define el período en el que se matricula y se califica.",
    create: "Crear año escolar",
    kind: "year",
  },
  grades: {
    title: "Grados y secciones",
    description: "Los grados oficiales y sus secciones por año escolar.",
    create: "Registrar grado",
    kind: "grade",
  },
  sections: {
    title: "Grados y secciones",
    description: "Los grados oficiales y sus secciones por año escolar.",
    create: "Registrar grado",
    kind: "section",
  },
  subjects: {
    title: "Materias",
    description: "El catálogo de asignaturas que se imparten en el colegio.",
    create: "Registrar materia",
    kind: "subject",
  },
  assignments: {
    title: "Carga docente",
    description: "Qué docente da cada materia en cada sección.",
    create: "Asignar docente",
    kind: "assignment",
  },
};
export function AcademicWorkspace({
  path = ["academic", "years"],
  canManageAcademic,
  members,
  canReadMembers,
  membersAvailable,
  ...data
}: Props) {
  const view = path[1] ?? "years",
    config = views[view] ?? views.years,
    creating = path[2] === "new";
  const s = useAcademicWorkspace(data);
  const manage = canManageAcademic && s.canReadAcademic && s.overviewAvailable;
  const tutor = useSectionTutor(
    data.csrfToken,
    s.canReadAcademic && s.overviewAvailable && (view === "grades" || view === "sections")
      ? s.filteredSections.map((section) => section.id).join(",")
      : "",
    s.overview,
  );
  const periods = useAcademicPeriods(data.csrfToken, s.handleRefresh);
  const nextYear = usePrepareNextYear(data.csrfToken, s.overview.academicYears, s.handleRefresh);
  const drawer = creating ? config.kind : s.openDrawer;
  useUnsavedChanges(
    (Boolean(drawer) &&
      (s.yearForm.formState.isDirty ||
        s.gradeForm.formState.isDirty ||
        s.sectionForm.formState.isDirty ||
        s.subjectForm.formState.isDirty ||
        s.assignmentForm.formState.isDirty)) ||
      Boolean(tutor.section && tutor.form.formState.isDirty) ||
      Boolean(periods.year && periods.isDirty),
  );
  const problem = s.problem;
  return (
    <div className={styles.workspace} aria-busy={s.isPending}>
      <header className={styles.pageHeader}>
        <div className={styles.pageHeaderText}>
          <h1 className={styles.pageTitle}>{config.title}</h1>
          <p className={styles.pageSubtitle}>{config.description}</p>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={loadStyles.refreshIcon}
            disabled={s.isPending}
            aria-label={s.isPending ? "Actualizando" : "Actualizar"}
            title="Actualizar"
            onClick={s.handleRefresh}
          >
            <RefreshCw
              size={15}
              aria-hidden="true"
              className={s.isPending ? styles.spin : undefined}
            />
          </button>
          {manage && (
            <button
              type="button"
              className={styles.primaryAction}
              onClick={() => s.toggleDrawer(config.kind)}
            >
              <Plus size={16} aria-hidden="true" />
              {config.create}
            </button>
          )}
        </div>
      </header>
      {problem && (
        <div className="animate-fade-in-up">
          <ProblemAlert problem={problem} />
        </div>
      )}
      {!s.overviewAvailable ? (
        <section className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
            title={
              problem
                ? "No se pudo cargar la información"
                : !s.canReadAcademic
                  ? "Sin permiso para consultar la estructura académica"
                  : "Información no disponible"
            }
            description={
              problem
                ? "Vuelve a intentarlo para obtener los registros del colegio."
                : "Tu equipo de administración puede revisar los accesos de tu cuenta."
            }
            action={
              problem ? (
                <button
                  type="button"
                  className={styles.secondaryAction}
                  disabled={s.isPending}
                  onClick={s.handleRefresh}
                >
                  Reintentar
                </button>
              ) : undefined
            }
          />
        </section>
      ) : creating && !manage ? (
        <section className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
            title="Sin permiso para modificar la estructura académica"
            description="Tu cuenta necesita permiso de gestión y el módulo habilitado para crear registros."
          />
        </section>
      ) : (
        <AcademicDirectory
          view={view}
          state={s}
          canManage={manage}
          tutors={tutor.tutors}
          csrfToken={data.csrfToken}
          members={members}
          onManagePeriods={(year) => {
            void periods.open(year);
          }}
          onPrepareNext={manage ? nextYear.open : undefined}
          onManageTutor={
            manage && canReadMembers && membersAvailable
              ? (sectionId) => {
                  const section = s.overview.sections.find((item) => item.id === sectionId);
                  if (
                    section &&
                    s.overview.academicYears.some(
                      (year) => year.id === section.academicYearId && !year.isClosed,
                    )
                  )
                    void tutor.open(section);
                }
              : undefined
          }
        />
      )}
      {drawer && manage && (
        <AcademicRecordForm
          kind={drawer}
          state={s}
          members={members}
          canReadMembers={canReadMembers}
          membersAvailable={membersAvailable}
        />
      )}
      {s.confirmation && manage && <AcademicYearConfirmation state={s} />}
      {nextYear.source && manage && <AcademicPrepareNextYear state={nextYear} />}
      {s.deletion.target && manage && <AcademicDeleteConfirmation deletion={s.deletion} />}
      {s.teacherChange.target && manage && (
        <AssignmentTeacherChangeDialog state={s.teacherChange} members={members} />
      )}
      {tutor.section && manage && <SectionTutorPanel state={tutor} members={members} />}
      {periods.year && <AcademicPeriodsPanel state={periods} canManage={manage} />}
    </div>
  );
}
