"use client";
import { ButtonLink } from "@/components/ui/button";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolPageHeading, SchoolMetrics } from "../../components/school-ui";
import { useUnsavedChanges } from "@/features/platform/hooks/use-unsaved-changes";
import { useEvaluationsWorkspace } from "../hooks/use-evaluations-workspace";
import { EvaluationFilters } from "./evaluation-filters";
import { AttendanceRollCallPanel } from "./attendance-roll-call-panel";
import { Gradebook } from "./gradebook";
import { EvaluationPolicies } from "./evaluation-policies";
import { ReportCards } from "./report-cards";
import type {
  AcademicStructureOverviewDto,
  GradingWorkspaceOverviewDto,
  ProblemDetails,
  ReportCardsOverviewDto,
  SectionAttendanceOverviewDto,
} from "@/lib/api/types";
interface Props {
  path?: string[];
  initialAcademicOverview: AcademicStructureOverviewDto;
  initialAttendance: SectionAttendanceOverviewDto;
  initialGrading: GradingWorkspaceOverviewDto;
  initialReportCards: ReportCardsOverviewDto;
  initialProblem: ProblemDetails | null;
  csrfToken: string;
  canRecordAttendance: boolean;
  canRecordGrades: boolean;
  canApproveGrades: boolean;
  canPublishReportCards: boolean;
  canManagePolicies?: boolean;
}
export function EvaluationsWorkspace({
  path = ["attendance"],
  initialProblem,
  canRecordAttendance,
  canRecordGrades,
  canApproveGrades,
  canPublishReportCards,
  canManagePolicies = false,
  ...data
}: Props) {
  const area = path[0],
    creating = path[2] === "new",
    s = useEvaluationsWorkspace({
      ...data,
      view:
        area === "settings"
          ? "policies"
          : area === "grading"
            ? "gradebook"
            : area === "report-cards"
              ? "report-cards"
              : "attendance",
    });
  useUnsavedChanges(
    s.effectiveAttendanceRoster.some((r) => r.isDirty) ||
      s.effectiveGradebookRows.some((r) => r.isDirty),
  );
  const title =
    area === "attendance"
      ? "Pase de lista"
      : area === "grading"
        ? "Calificaciones"
        : area === "settings"
          ? creating
            ? "Nuevas reglas de calificación"
            : "Reglas de calificación"
          : "Boletas";
  const metrics =
    area === "attendance"
      ? [
          {
            label: "Estudiantes de la sección",
            value: s.attendanceOverview.metrics.totalEnrolled,
          },
          { label: "Registros guardados", value: s.attendanceOverview.metrics.recordedCount },
          { label: "Presentes", value: s.attendanceOverview.metrics.presentCount },
          {
            label: "Ausencias / tardanzas",
            value:
              s.attendanceOverview.metrics.absentCount +
              " / " +
              s.attendanceOverview.metrics.lateCount,
          },
        ]
      : area === "grading"
        ? [
            { label: "Estudiantes", value: s.gradingOverview.metrics.totalStudentsInSection },
            { label: "Notas capturadas", value: s.gradingOverview.metrics.gradedStudentsCount },
            {
              label: "Promedio del período",
              value: s.gradingOverview.metrics.averageScore.toFixed(1),
            },
            {
              label: "Nota mínima",
              value: s.gradingOverview.activePolicy?.minPassingScore ?? "Sin política",
            },
          ]
        : [];
  const problem = s.problem ?? initialProblem;
  if (area === "settings") {
    return (
      <div>
        {problem && <ProblemAlert problem={problem} />}
        <EvaluationPolicies state={s} creating={creating} canManage={canManagePolicies} />
      </div>
    );
  }
  return (
    <div>
      {problem && <ProblemAlert problem={problem} />}
      <SchoolPageHeading
        onRefresh={creating ? undefined : () => void s.handleRefresh()}
        refreshing={s.isLoadingFilters}
        title={title}
        description={
          area === "attendance"
            ? "Registra presencia, ausencia, tardanza o excusa. Sin marcar no significa ausente."
            : area === "grading"
              ? "Registra notas por materia y período. La aprobación corresponde a otro usuario autorizado."
              : area === "settings"
                ? "Define la nota mínima para aprobar una materia y cómo se calcula su final en cada año escolar."
                : "Publica versiones y consulta el historial académico de cada estudiante."
        }
        back={creating ? "/settings/policies" : undefined}
        actions={
          area === "grading" ? (
            <ButtonLink variant="outline" href="/settings/policies">
              Reglas de calificación
            </ButtonLink>
          ) : area === "settings" && !creating && canManagePolicies ? (
            <ButtonLink href="/settings/policies/new">Crear reglas de calificación</ButtonLink>
          ) : undefined
        }
      />
      {!creating && <EvaluationFilters state={s} area={area} />}{" "}
      {metrics.length > 0 && <SchoolMetrics items={metrics} />}{" "}
      {area === "attendance" ? (
        <AttendanceRollCallPanel
          sectionLabel={s.attendanceOverview.selectedSectionLabel}
          selectedDate={s.selectedDate}
          roster={s.effectiveAttendanceRoster}
          canRecordAttendance={canRecordAttendance}
          isSubmitting={s.isSubmitting || s.isLoadingFilters}
          onSetStudentAttendance={s.handleSetStudentAttendance}
          onSetJustification={s.handleSetAttendanceJustification}
          onMarkAllPresent={s.handleMarkAllPresent}
          onSaveBatch={s.handleSaveAttendanceBatch}
        />
      ) : area === "grading" ? (
        <Gradebook state={s} canRecord={canRecordGrades} canApprove={canApproveGrades} />
      ) : area === "settings" ? (
        !canManagePolicies ? (
          <EmptyState
            variant="school"
            title="Sin permiso para administrar reglas de calificación"
            description="La configuración académica corresponde a la administración de la institución."
          />
        ) : (
          <EvaluationPolicies state={s} creating={creating} />
        )
      ) : (
        <ReportCards state={s} canPublish={canPublishReportCards} />
      )}
    </div>
  );
}
