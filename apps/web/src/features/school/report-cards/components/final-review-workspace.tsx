"use client";
import { ArrowLeft, FileDown, RefreshCw, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolPagination } from "../../components/school-pagination";
import { GRADING_PERIODS } from "../../grading/schemas/grading-types";
import { enrollmentPeriodPdfUrl } from "../api/final-review-api";
import { useFinalReview, type FinalReviewData } from "../hooks/use-final-review";
import { TutoredSections } from "./tutored-sections";
import { FinalStudentReview } from "./final-student-review";
import { FinalReviewActions } from "./final-review-actions";
import { PublishedFinalHistory } from "./published-final-history";
import { PendingFinalPublications } from "./pending-final-publications";
import styles from "../../components/academic-workflow.module.css";

const PERIOD_PDF_OPTIONS = GRADING_PERIODS.map((period) => ({
  value: period,
  label: `Período ${period}`,
}));

export function FinalReviewWorkspace({ data }: { data: FinalReviewData }) {
  const s = useFinalReview(data),
    detail = Boolean(data.sectionId);
  return (
    <div className={styles.workspace} aria-busy={s.busy}>
      <header className={styles.heading}>
        <div className="min-w-0 flex-1">
          {detail && (
            <Button
              variant="ghost"
              size="sm"
              className="mb-3 -ml-3"
              disabled={s.busy}
              onClick={s.back}
            >
              <ArrowLeft aria-hidden="true" />
              Mis secciones a cargo
            </Button>
          )}
          <h1 className="text-school-page">
            {detail ? (s.workspace?.sectionLabel ?? "Revisión final") : "Boletas"}
          </h1>
          <p className="text-school-body text-school-secondary mt-1.5">
            {detail
              ? `${s.workspace?.academicYearName ?? ""} · ${s.isCurrentFinalPublished ? "Boletas finales publicadas" : "Revisión del docente tutor"}`
              : "Revisa y publica las finales de tus secciones a cargo."}
          </p>
        </div>
        <Button variant="outline" disabled={s.busy} onClick={() => void s.refresh()}>
          <RefreshCw aria-hidden="true" />
          {s.busy ? "Actualizando…" : "Actualizar"}
        </Button>
      </header>
      {s.problem && <ProblemAlert problem={s.problem} />}
      {!data.canRead ? (
        <EmptyState
          variant="school"
          title="Sin acceso a Boletas"
          description="La revisión final corresponde al docente tutor vigente de la sección y requiere el módulo habilitado."
        />
      ) : !detail ? (
        <TutoredSections state={s} />
      ) : !s.workspace ? (
        <EmptyState
          variant="school"
          title="La revisión no está disponible"
          description="Actualiza la vista o vuelve a tus secciones a cargo."
        />
      ) : s.isCurrentFinalPublished ? null : !s.canReview ? (
        <section className={styles.surface}>
          <EmptyState
            variant="school"
            title="La sección aún no está lista para revisión"
            description={
              s.workspace.blockedReason ??
              "Deben publicarse los cuatro períodos de todas las materias de la sección. Antes de completarlos no se muestran notas de otros docentes."
            }
          />
          {s.workspace.pendingPublications.length > 0 && (
            <div className="border-school-border border-t p-6">
              <PendingFinalPublications publications={s.workspace.pendingPublications} expanded />
            </div>
          )}
        </section>
      ) : (
        <>
          <div className={styles.heading}>
            <div className="flex flex-wrap gap-3">
              <Badge variant={s.workspace.approvedReviewId ? "success" : "secondary"}>
                {s.workspace.approvedReviewId ? "Revisión aprobada" : "Pendiente de revisión"}
              </Badge>
              {s.snapshots.length > 0 && <Badge variant="success">Hay boletas publicadas</Badge>}
            </div>
            <div className="flex flex-wrap gap-3">
              {s.workspace.canApprove && (
                <Button variant="outline" disabled={s.busy} onClick={s.openApprove}>
                  Aprobar revisión final
                </Button>
              )}
              {s.workspace.canPublish && (
                <Button disabled={s.busy} onClick={s.openPublish}>
                  {s.snapshots.length ? "Publicar rectificación" : "Publicar boletas finales"}
                </Button>
              )}
            </div>
          </div>
          {s.workspace.blockedReason && (
            <p className={styles.notice} role="status">
              {s.workspace.blockedReason}
            </p>
          )}
          <p className={styles.metadata}>
            Política: {s.workspace.evaluationPolicyName ?? "No disponible"} · Finales calculadas por
            materia; su cálculo no publica boletas. Los PDF de período requieren completar las
            publicaciones P1–P4 de toda la sección.
          </p>
          <section className={styles.surface} aria-label="Finales de la sección">
            <div className={styles.toolbar}>
              <div className={styles.search}>
                <Search aria-hidden="true" />
                <Input
                  type="search"
                  aria-label="Buscar estudiantes para revisión final"
                  placeholder="Buscar nombre o código"
                  value={s.query}
                  onChange={(event) => s.setQuery(event.target.value)}
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Select
                  aria-label="Período para PDF tras completar P1–P4"
                  options={PERIOD_PDF_OPTIONS}
                  value={s.periodPdfCode}
                  onValueChange={s.setPeriodPdfCode}
                  className="w-40"
                />
                <span role="status" className="text-school-small text-school-secondary">
                  {s.studentList.total} de {s.students.length} estudiantes
                </span>
              </div>
            </div>
            {!s.studentList.total ? (
              <EmptyState
                variant="school"
                title={
                  s.query
                    ? "Sin estudiantes coincidentes"
                    : "La sección no tiene estudiantes para revisar"
                }
              />
            ) : (
              <ul
                key={s.studentList.page}
                className={styles.list}
                aria-label="Estudiantes para revisión final"
              >
                {s.studentList.rows.map((student) => {
                  const latest = s.snapshots
                    .filter((snapshot) => snapshot.enrollmentId === student.enrollmentId)
                    .sort((a, b) => b.versionNumber - a.versionNumber)[0];
                  return (
                    <li key={student.enrollmentId} className={styles.row}>
                      <div>
                        <h2 className="text-school-button font-semibold">
                          {student.studentFullName}
                        </h2>
                        <p className="text-school-label text-school-secondary mt-1">
                          {student.studentCode}
                        </p>
                      </div>
                      <Badge variant={latest ? "success" : "secondary"}>
                        {latest
                          ? `Publicada · v${latest.versionNumber}`
                          : s.workspace?.approvedReviewId
                            ? "Revisada"
                            : "Por revisar"}
                      </Badge>
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={enrollmentPeriodPdfUrl(student.enrollmentId, s.periodPdfCode)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={buttonStyles({ variant: "outline", size: "sm" })}
                        >
                          <FileDown aria-hidden="true" />
                          PDF de período
                        </a>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => s.setStudentId(student.enrollmentId)}
                        >
                          Revisar materias
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {s.studentList.pages > 1 && (
              <SchoolPagination variant="school" {...s.studentList} onPage={s.setPage} />
            )}
            <div className={styles.footer}>
              <p className="text-school-small text-school-secondary">
                La aprobación y publicación abarcan a toda la sección, incluidas otras páginas.
              </p>
            </div>
          </section>
          <FinalStudentReview state={s} />
          <FinalReviewActions state={s} />
        </>
      )}
      {data.canRead && s.snapshots.length > 0 && (
        <PublishedFinalHistory snapshots={s.snapshots} canReviewCurrent={s.canReview} />
      )}
    </div>
  );
}
