import { FileDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SchoolSidePanel } from "../../components/school-side-panel";
import { GRADING_PERIODS } from "../../grading/schemas/grading-types";
import { snapshotPdfUrl } from "../api/final-review-api";
import type { FinalReviewState } from "../hooks/use-final-review";
import styles from "../../components/academic-workflow.module.css";

export function FinalStudentReview({ state: s }: { state: FinalReviewState }) {
  if (!s.canReview || !s.student || !s.workspace) return null;
  const history = s.snapshots
    .filter((snapshot) => snapshot.enrollmentId === s.student?.enrollmentId)
    .sort((a, b) => b.versionNumber - a.versionNumber);
  return (
    <SchoolSidePanel
      title={s.student.studentFullName}
      subtitle={s.student.studentCode}
      busy={false}
      onClose={() => s.setStudentId(null)}
      onSubmit={(event) => event.preventDefault()}
      submitLabel="Cerrar"
      hideSubmit
    >
      <p className="text-school-small text-school-secondary">
        {s.workspace.sectionLabel} · {s.workspace.academicYearName}
      </p>
      <div className={styles.matrix}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Materia</TableHead>
              {GRADING_PERIODS.map((period) => (
                <TableHead key={period}>{period}</TableHead>
              ))}
              <TableHead>Final</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {s.workspace.subjects.map((subject) => {
              const score = s.student?.subjects.find(
                (item) => item.subjectId === subject.subjectId,
              );
              return (
                <TableRow key={subject.subjectId}>
                  <TableCell>
                    <span className="font-semibold">{subject.subjectName}</span>
                    <span className="text-school-label text-school-secondary block">
                      {subject.subjectCode}
                    </span>
                  </TableCell>
                  {GRADING_PERIODS.map((period) => (
                    <TableCell key={period}>{score?.periodScores[period] ?? "—"}</TableCell>
                  ))}
                  <TableCell className="font-semibold">
                    <span className="inline-flex items-center gap-2">
                      {score?.finalScore ?? "—"}
                      {score && (
                        <Badge
                          variant={score.isPassing ? "success" : "destructive"}
                          aria-label={score.isPassing ? "Aprobado" : "Reprobado"}
                          title={score.isPassing ? "Aprobado" : "Reprobado"}
                        >
                          {score.isPassing ? "A" : "R"}
                        </Badge>
                      )}
                    </span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <p className="text-school-small text-school-secondary">
        La final es el promedio de los cuatro períodos consolidados, calculado automáticamente con
        la política versionada. No se reemplazan notas faltantes por cero.
      </p>
      <p className="text-school-label text-school-muted">
        Política: {s.workspace.evaluationPolicyName ?? "No disponible"}
      </p>
      {history.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-school-button font-semibold">Historial de boletas finales</h3>
          {history.map((snapshot) => (
            <article
              key={snapshot.id}
              className="border-school-border space-y-2 rounded-xl border p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant="success">Versión {snapshot.versionNumber}</Badge>
                <a
                  href={snapshotPdfUrl(snapshot.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonStyles({ variant: "outline", size: "sm" })}
                >
                  <FileDown aria-hidden="true" />
                  Descargar PDF
                </a>
              </div>
              <p className="text-school-small text-school-secondary">
                {new Date(snapshot.publishedAtUtc).toLocaleString("es-DO")}
              </p>
              <p className="text-school-label text-school-secondary">
                Publicó: {snapshot.publishedByDisplayName}
              </p>
              {snapshot.correctionReason && (
                <p className="text-school-small">{snapshot.correctionReason}</p>
              )}
            </article>
          ))}
        </section>
      )}
    </SchoolSidePanel>
  );
}
