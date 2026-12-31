"use client";

import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { useReportDemo } from "../hooks/use-report-demo";
import { REPORT_STEPS } from "../lib/sample-report";
import styles from "./report-demo.module.css";

const cssVars = (vars: Record<string, number>) => vars as CSSProperties;

export function ReportDemo() {
  const demo = useReportDemo();
  const { completive, failed } = demo;
  return (
    <figure className={styles.sheet} aria-label="Boletín de ejemplo interactivo">
      <div className={styles.head}>
        <div>
          <p className={styles.title}>Boletín de calificaciones</p>
          <p className={styles.course}>1.º de Secundaria A, año escolar 2026-2027</p>
        </div>
        <div
          className={styles.steps}
          role="group"
          aria-label="Momento del año"
          style={cssVars({ "--step": demo.step })}
        >
          {REPORT_STEPS.map((label, index) => (
            <button
              key={label}
              type="button"
              aria-pressed={demo.step === index}
              onClick={() => demo.setStep(index)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <table className={styles.grid}>
        <thead>
          <tr>
            <th scope="col">Asignaturas</th>
            {["P1", "P2", "P3", "P4", "C.F."].map((label) => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {demo.rows.map((row, rowIndex) => (
            <tr key={row.name}>
              <th scope="row">{row.name}</th>
              {[...row.scores, row.finalScore].map((score, column) => {
                const isShown = column <= demo.step;
                return (
                  <td
                    key={column}
                    className={cn(
                      column === 4 && styles.final,
                      column === 4 && !row.isPassing && styles.failing,
                    )}
                  >
                    <span
                      data-shown={isShown}
                      aria-hidden={!isShown}
                      style={cssVars({ "--row": rowIndex, "--column": column })}
                    >
                      {score}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <div className={styles.recovery} data-open={demo.isFinal} inert={!demo.isFinal}>
        <div className={styles.recoveryInner}>
          <div className={styles.slider}>
            <label htmlFor="exam-score">
              {failed.name} quedó en {failed.finalScore}. Mueve la nota de la prueba completiva:
            </label>
            <input
              id="exam-score"
              type="range"
              min={40}
              max={100}
              step={2}
              value={demo.examScore}
              onChange={(event) => demo.setExamScore(Number(event.target.value))}
              style={cssVars({ "--fill": (demo.examScore - 40) / 60 })}
            />
          </div>
          <dl className={styles.sum}>
            <div>
              <dt>50% C.F.</dt>
              <dd>{completive.finalShare}</dd>
            </div>
            <div>
              <dt>50% de {demo.examScore}</dt>
              <dd>{completive.examShare}</dd>
            </div>
            <div className={styles.result} data-passing={completive.isPassing}>
              <dt>Completiva</dt>
              <dd>{completive.result}</dd>
            </div>
          </dl>
          <p className={styles.verdict} data-passing={completive.isPassing} aria-live="polite">
            <span key={String(completive.isPassing)}>
              {completive.isPassing ? "Aprueba la materia" : "Pasa a la extraordinaria"}
            </span>
          </p>
        </div>
      </div>
      <figcaption>Datos de ejemplo. Prueba los períodos para ver cómo se completa.</figcaption>
    </figure>
  );
}
