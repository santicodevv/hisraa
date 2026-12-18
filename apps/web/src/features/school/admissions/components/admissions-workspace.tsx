"use client";
import Link from "next/link";
import { Plus, RefreshCw } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { useUnsavedChanges } from "@/features/platform/hooks/use-unsaved-changes";
import { useAdmissionsWorkspace } from "../hooks/use-admissions-workspace";
import type { AdmissionApplicationDto, DocumentRequirementDto } from "../schemas/admission-schemas";
import type { AcademicYearDto, GradeLevelDto, ProblemDetails } from "@/lib/api/types";
import { AdmissionAcceptDialog, AdmissionRejectDialog } from "./admission-decision-dialogs";
import { AdmissionFormPanel } from "./admission-form-panel";
import { AdmissionList } from "./admission-list";
import styles from "./admissions.module.css";

interface Props {
  initialAdmissions: AdmissionApplicationDto[];
  requirements: DocumentRequirementDto[];
  academicYears: AcademicYearDto[];
  gradeLevels: GradeLevelDto[];
  initialProblem: ProblemDetails | null;
  csrfToken: string;
  canRead: boolean;
  canManage: boolean;
  admissionsAvailable: boolean;
}

export function AdmissionsWorkspace({ canRead, ...data }: Props) {
  const s = useAdmissionsWorkspace(data);
  useUnsavedChanges(s.admissionForm.formState.isDirty && s.panel !== null);
  const available = canRead && s.available;
  return (
    <div className={styles.workspace} aria-busy={s.isPending}>
      <header className={styles.pageHeader}>
        <div className={styles.pageHeaderText}>
          <h1 className={styles.pageTitle}>Inscripciones</h1>
          <p className={styles.pageSubtitle}>
            Solicitudes de estudiantes nuevos. Al aceptarlas se crea el expediente.
          </p>
        </div>
        {available && (
          <div className={styles.headerActions}>
            <button
              type="button"
              className={styles.secondaryAction}
              disabled={s.isPending}
              onClick={s.handleRefresh}
            >
              <RefreshCw
                size={15}
                className={s.isPending ? styles.spin : undefined}
                aria-hidden="true"
              />
              {s.isPending ? "Actualizando…" : "Actualizar"}
            </button>
            {s.canManage && (
              <button type="button" className={styles.primaryAction} onClick={s.openCreate}>
                <Plus size={16} aria-hidden="true" />
                Nueva solicitud
              </button>
            )}
          </div>
        )}
      </header>
      {s.problem && (
        <div className="animate-fade-in-up">
          <ProblemAlert problem={s.problem} />
        </div>
      )}
      {s.accepted && (
        <Alert variant="success" className={styles.banner} role="status">
          <AlertTitle>Solicitud aceptada</AlertTitle>
          <AlertDescription className={styles.bannerBody}>
            <span>
              Se creó el expediente {s.accepted.studentCode} de {s.accepted.fullName}.
            </span>
            <span className="flex items-center gap-2">
              {s.accepted.studentId && (
                <Link className={styles.studentLink} href={`/students/${s.accepted.studentId}`}>
                  Ver expediente
                </Link>
              )}
              <Button size="sm" variant="ghost" onClick={s.dismissAccepted}>
                Cerrar
              </Button>
            </span>
          </AlertDescription>
        </Alert>
      )}
      {!available ? (
        <section className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
            title={
              s.problem
                ? "No se pudo cargar la información"
                : !canRead
                  ? "Sin permiso para consultar inscripciones"
                  : "Información no disponible"
            }
            description={
              s.problem
                ? "Vuelve a intentarlo para obtener las solicitudes del colegio."
                : "Tu equipo de administración puede revisar los accesos de tu cuenta."
            }
            action={
              s.problem && canRead ? (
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
      ) : (
        <AdmissionList state={s} />
      )}
      {s.canManage && s.panel && <AdmissionFormPanel state={s} />}
      {s.canManage && s.acceptTarget && <AdmissionAcceptDialog state={s} />}
      {s.canManage && s.rejectTarget && <AdmissionRejectDialog state={s} />}
    </div>
  );
}
