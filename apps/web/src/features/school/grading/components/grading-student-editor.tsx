import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import type { TeacherGradingState } from "../hooks/use-teacher-grading";
import { GRADING_PERIODS } from "../schemas/grading-types";
import styles from "./grading-notebook.module.css";

export function GradingStudentEditor({ state: s }: { state: TeacherGradingState }) {
  const row = s.student;
  if (!row || row.ownershipBlocked) return null;
  return (
    <div id="grading-student-editor" className={styles.editor}>
      <div key={row.enrollmentId} className={`${styles.editorHeading} ${styles.studentReveal}`}>
        <div>
          <p className="text-school-small text-school-secondary">{row.studentCode}</p>
          <h2 className="text-school-section mt-1">{row.studentFullName}</h2>
        </div>
        <Badge variant={row.isDirty ? "warning" : row.isLocked ? "success" : "secondary"}>
          {row.isDirty
            ? "Sin guardar"
            : row.isLocked
              ? "Publicada"
              : row.numericScore !== null
                ? "Guardada"
                : "Sin registrar"}
        </Badge>
      </div>
      <div className={styles.capture}>
        <label htmlFor="grading-student-score" className="text-school-button font-semibold">
          Calificación de {s.period}
        </label>
        <div className={styles.scoreEntry}>
          <Input
            id="grading-student-score"
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step="0.01"
            aria-label={`Calificación de ${s.period} de ${row.studentFullName}`}
            aria-describedby="grading-score-help"
            placeholder="—"
            value={row.scoreInput}
            disabled={!s.canEdit || row.isLocked || !s.workspace?.activePolicy}
            onChange={(event) => s.setScore(row.enrollmentId, event.target.value)}
          />
          <span> / 100</span>
        </div>
        <p id="grading-score-help" className="text-school-small text-school-secondary">
          {row.isLocked
            ? "Este período está publicado. Usa Corregir período para registrar una nueva versión."
            : "El cambio permanece como borrador hasta que guardes. Puedes pasar a otro estudiante sin perderlo."}
        </p>
      </div>
      <div className={styles.studentNavigation}>
        <Button variant="outline" disabled={!s.canPreviousStudent} onClick={s.previousStudent}>
          <ArrowLeft aria-hidden="true" />
          Anterior
        </Button>
        <span
          className="text-school-small text-school-secondary"
          aria-live="polite"
          aria-atomic="true"
        >
          <span className="sr-only">{row.studentFullName}. </span>
          {s.studentPosition} de {s.studentTotal}
        </span>
        <Button variant="outline" disabled={!s.canNextStudent} onClick={s.nextStudent}>
          Siguiente
          <ArrowRight aria-hidden="true" />
        </Button>
      </div>
      <section className={styles.savedSummary} aria-label="Notas guardadas del estudiante">
        <h3 className="text-school-button font-semibold">Notas guardadas</h3>
        <p className="text-school-small text-school-secondary mt-1">
          Este resumen no incluye los cambios sin guardar.
        </p>
        <dl className={styles.periodSummary}>
          {GRADING_PERIODS.map((period) => (
            <div key={period} data-current={period === s.period || undefined}>
              <dt>{period}</dt>
              <dd>{row.periodScores[period] ?? "—"}</dd>
            </div>
          ))}
          <div className={styles.finalScore}>
            <dt>Final calculada</dt>
            <dd>{row.finalScore ?? "Pendiente"}</dd>
          </div>
        </dl>
        <p className="text-school-small text-school-secondary">
          La final se calcula tras publicar los cuatro períodos. El docente tutor revisa y publica
          la boleta por separado.
        </p>
      </section>
    </div>
  );
}
