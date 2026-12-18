"use client";
import Link from "next/link";
import { Plus, RefreshCw, Upload } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { useUnsavedChanges } from "@/features/platform/hooks/use-unsaved-changes";
import { useStudentsWorkspace } from "../hooks/use-students-workspace";
import { StudentCreateForm } from "./student-create-form";
import { StudentDirectory } from "./student-directory";
import { StudentProfile } from "./student-profile";
import { StudentActionDialog } from "./student-action-dialog";
import { GuardianDirectory } from "./guardian-directory";
import { EnrollmentDirectory } from "./enrollment-directory";
import { useGuardianDocuments } from "../hooks/use-guardian-documents";
import { GuardianDocumentsPanel } from "./guardian-documents-panel";
import { useStudentHealth } from "../hooks/use-student-health";
import { useStudentDocuments } from "../hooks/use-student-documents";
import { useStudentCsvImport } from "../hooks/use-student-csv-import";
import { StudentCsvImportPanel } from "./student-csv-import-panel";
import type {
  EnrollmentsOverviewDto,
  ProblemDetails,
  StudentDirectoryOverviewDto,
} from "@/lib/api/types";
import styles from "./students.module.css";
interface Props {
  path?: string[];
  initialDirectory: StudentDirectoryOverviewDto;
  initialEnrollments: EnrollmentsOverviewDto;
  initialProblem: ProblemDetails | null;
  csrfToken: string;
  canManageStudents: boolean;
  canManageEnrollments: boolean;
  canReadStudents: boolean;
  canReadEnrollments: boolean;
  directoryAvailable: boolean;
  enrollmentsAvailable: boolean;
  canReadDocuments?: boolean;
  canManageDocuments?: boolean;
}
export function StudentsWorkspace({
  path = ["students"],
  canManageStudents,
  canManageEnrollments,
  canReadDocuments = false,
  canManageDocuments = false,
  ...data
}: Props) {
  const [area, record] = path;
  const guardian = area === "guardians";
  const profile = area === "students" && !!record && record !== "new";
  const documents = useGuardianDocuments({
    csrfToken: data.csrfToken,
    canRead: canReadDocuments,
    canManage: canManageDocuments,
  });
  const s = useStudentsWorkspace({ ...data, studentId: profile ? record : undefined });
  const create = canManageStudents && s.canReadStudents && s.directoryAvailable;
  const activeProfileStudentId = profile ? (s.selectedStudent?.id ?? null) : null;
  const health = useStudentHealth({
    studentId: activeProfileStudentId,
    csrfToken: data.csrfToken,
    canRead: s.canReadStudents && s.directoryAvailable,
    canManage: create,
  });
  const studentDocuments = useStudentDocuments({
    studentId: activeProfileStudentId,
    enrollmentId: s.selectedStudent?.latestEnrollment?.enrollmentId ?? null,
    csrfToken: data.csrfToken,
    canRead: s.canReadStudents && s.directoryAvailable,
    canManage: create,
  });
  const csvImport = useStudentCsvImport({
    csrfToken: data.csrfToken,
    availableSections: s.availableSections,
    onImported: s.handleRefresh,
  });
  useUnsavedChanges(
    s.studentForm.formState.isDirty ||
      s.editStudentForm.formState.isDirty ||
      s.guardianForm.formState.isDirty ||
      (health.panelOpen && health.form.formState.isDirty),
  );
  const panel = record === "new" ? (guardian ? "guardian" : "student") : s.openDrawer;
  const problem = s.problem;
  return (
    <div className={styles.workspace} aria-busy={s.isPending}>
      {!profile && (
        <header className={styles.pageHeader}>
          <div className={styles.pageHeaderText}>
            <h1 className={styles.pageTitle}>
              {area === "enrollments" ? "Matrículas" : guardian ? "Responsables" : "Estudiantes"}
            </h1>
            <p className={styles.pageSubtitle}>
              {area === "enrollments"
                ? "Consulta cupos y administra matrículas por sección y año escolar."
                : guardian
                  ? "Padres, madres y tutores vinculados a los estudiantes."
                  : "Expedientes permanentes, consultas y vínculos con responsables."}
            </p>
          </div>
          <div className={styles.headerActions}>
            <button
              type="button"
              className={styles.secondaryAction}
              disabled={s.isPending}
              onClick={s.handleRefresh}
            >
              <RefreshCw
                size={15}
                aria-hidden="true"
                className={s.isPending ? styles.spin : undefined}
              />
              {s.isPending ? "Actualizando…" : "Actualizar"}
            </button>
            {area !== "enrollments" && create && !guardian && (
              <button
                type="button"
                className={styles.secondaryAction}
                disabled={s.isPending}
                onClick={csvImport.openPanel}
              >
                <Upload size={15} aria-hidden="true" />
                Importar CSV
              </button>
            )}
            {area !== "enrollments" && create && (
              <button
                type="button"
                className={styles.primaryAction}
                onClick={() => s.toggleDrawer(guardian ? "guardian" : "student")}
              >
                <Plus size={16} aria-hidden="true" />
                {guardian ? "Nuevo responsable" : "Nuevo estudiante"}
              </button>
            )}
          </div>
        </header>
      )}
      {problem && <ProblemAlert problem={problem} />}
      {!s.directoryAvailable && area !== "enrollments" ? (
        <section className={styles.directory}>
          <EmptyState
            variant="school"
            title={
              problem
                ? "No se pudo cargar la información"
                : !s.canReadStudents
                  ? "Sin permiso para consultar estudiantes"
                  : "Información no disponible"
            }
            description={
              problem
                ? "Vuelve a intentarlo para obtener los registros del colegio."
                : "Tu equipo de administración puede revisar los accesos de tu cuenta."
            }
            action={
              problem ? (
                <Button variant="outline" disabled={s.isPending} onClick={s.handleRefresh}>
                  Reintentar
                </Button>
              ) : undefined
            }
          />
        </section>
      ) : record === "new" && !create ? (
        <section className={styles.directory}>
          <EmptyState
            variant="school"
            title="Sin permiso para crear registros"
            description="Tu cuenta necesita permiso de gestión y un módulo habilitado para crear registros."
            action={<Link href={guardian ? "/guardians" : "/students"}>Volver al directorio</Link>}
          />
        </section>
      ) : profile ? (
        s.selectedStudent ? (
          <StudentProfile
            state={s}
            canManageStudents={create}
            canManageEnrollments={canManageEnrollments && s.enrollmentsAvailable}
            documents={documents}
            health={health}
            studentDocuments={studentDocuments}
          />
        ) : (
          <EmptyState
            variant="school"
            title="Expediente no encontrado"
            action={<Link href="/students">Volver a estudiantes</Link>}
          />
        )
      ) : area === "enrollments" ? (
        <EnrollmentDirectory state={s} canManage={canManageEnrollments} />
      ) : guardian ? (
        <GuardianDirectory state={s} canCreate={create} documents={documents} />
      ) : (
        <StudentDirectory state={s} canCreate={create} />
      )}
      {create && (panel === "student" || panel === "edit-student" || panel === "guardian") && (
        <StudentCreateForm
          state={s}
          guardian={panel === "guardian"}
          editingStudent={panel === "edit-student"}
        />
      )}
      <StudentActionDialog state={s} />
      {create && csvImport.open && <StudentCsvImportPanel state={csvImport} />}
      {documents.guardian && <GuardianDocumentsPanel state={documents} />}
      {s.createdStudent && (
        <div className="flex justify-end">
          <Link
            href={"/students/" + s.createdStudent.id}
            className="ui-button text-school-button inline-flex min-h-11 items-center underline underline-offset-4"
          >
            Ver ficha de {s.createdStudent.fullName}
          </Link>
        </div>
      )}
    </div>
  );
}
