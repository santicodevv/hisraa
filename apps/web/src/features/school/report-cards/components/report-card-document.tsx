"use client";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { studentInitials } from "../../students/schemas/student-directory";
import {
  formatScore,
  periodLabel,
  recoveryOutcome,
  reportCardTitle,
  schoolYearLabel,
  type ReportCardDocumentDto,
  type ReportCardRowDto,
} from "../schemas/report-card-schemas";
import styles from "./report-cards.module.css";

const COLUMNS = ["p1", "p2", "p3", "p4", "final"] as const;

function ScoreTable({ title, rows, period }: ScoreTableProps) {
  // El color de aprobado o reprobado corresponde a la última nota del boletín.
  const judged = period.toLowerCase();
  return (
    <table className={styles.docTable}>
      <thead>
        <tr>
          <th scope="col">{title}</th>
          {COLUMNS.map((column) => (
            <th key={column} scope="col">
              {column === "final" ? "Final" : column.toUpperCase()}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.subjectName}>
            <th scope="row">{row.subjectName}</th>
            {COLUMNS.map((column) => (
              <td
                key={column}
                className={cn(
                  column === judged && styles.docJudged,
                  column === judged && !row.isPassing && styles.docFailing,
                )}
              >
                {formatScore(row[column])}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
interface ScoreTableProps {
  title: string;
  rows: ReportCardRowDto[];
  period: ReportCardDocumentDto["periodCode"];
}

/** Boletín en pantalla: mismo contenido y orden que el PDF que se imprime. */
export function ReportCardDocument({ document: d }: { document: ReportCardDocumentDto }) {
  const [logoFailed, setLogoFailed] = useState(false);
  return (
    <article className={styles.doc} aria-label={`Boletín de ${d.studentFullName}`}>
      <header className={styles.docHead}>
        {logoFailed ? (
          <span className={styles.docInitials} aria-hidden="true">
            {studentInitials(d.institutionName)}
          </span>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- El logo privado llega por el BFF con la sesión del usuario.
          <img
            src="/api/bff/tenant/settings/logo/compact"
            alt=""
            className={styles.docLogo}
            onError={() => setLogoFailed(true)}
          />
        )}
        <div className={styles.docSchool}>
          <strong>{d.institutionName}</strong>
          {d.centerCode && <span>Código MINERD {d.centerCode}</span>}
          {d.address && <span>{d.address}</span>}
        </div>
        <div className={styles.docTitle}>
          <strong>{reportCardTitle(d.periodCode)}</strong>
          <span>{schoolYearLabel(d.academicYearName)}</span>
          {(d.versionNumber ?? 0) > 1 && <span>Versión {d.versionNumber}</span>}
        </div>
      </header>

      <dl className={styles.docFields}>
        <div>
          <dt>Estudiante</dt>
          <dd>{d.studentFullName}</dd>
        </div>
        <div>
          <dt>Código</dt>
          <dd>{d.studentCode}</dd>
        </div>
        <div>
          <dt>Grado y sección</dt>
          <dd>{d.sectionLabel}</dd>
        </div>
        {d.technicalTrackName && (
          <div>
            <dt>Técnica</dt>
            <dd>{d.technicalTrackName}</dd>
          </div>
        )}
      </dl>

      <div className={styles.docScroll}>
        <ScoreTable title="Asignatura" rows={d.subjects} period={d.periodCode} />
        {d.technicalSubjects.length > 0 && (
          <ScoreTable
            title={
              d.technicalTrackName
                ? `Módulos técnicos — ${d.technicalTrackName}`
                : "Módulos técnicos"
            }
            rows={d.technicalSubjects}
            period={d.periodCode}
          />
        )}
      </div>
      <p className={styles.docAverage}>
        <strong>
          {d.periodCode === "FINAL" ? "Promedio final" : `Promedio de ${periodLabel(d.periodCode)}`}
          : {formatScore(d.average)}
        </strong>
        <span>Mínimo para aprobar: {formatScore(d.minPassingScore)}</span>
      </p>

      {d.recoveries.length > 0 && (
        <div className={styles.docScroll}>
          <table className={styles.docTable}>
            <thead>
              <tr>
                <th scope="col">Recuperaciones</th>
                <th scope="col">Final</th>
                <th scope="col">Completivo</th>
                <th scope="col">Extraordinario</th>
                <th scope="col">Resultado</th>
              </tr>
            </thead>
            <tbody>
              {d.recoveries.map((item) => (
                <tr key={item.subjectName}>
                  <th scope="row">{item.subjectName}</th>
                  <td>{formatScore(item.finalScore)}</td>
                  <td>{formatScore(item.completiveScore)}</td>
                  <td>{formatScore(item.extraordinaryScore)}</td>
                  <td
                    className={cn(styles.docJudged, item.status === "Failed" && styles.docFailing)}
                  >
                    {recoveryOutcome(item)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {d.observation && (
        <div className={styles.docObservation}>
          <span>Observación del tutor</span>
          <p>{d.observation}</p>
        </div>
      )}
      <footer className={styles.docSignatures}>
        <div>
          <span aria-hidden="true" />
          Dirección
        </div>
        <div>
          <span aria-hidden="true" />
          Tutor
          {d.tutorName && <strong>{d.tutorName}</strong>}
        </div>
        <div>
          <span aria-hidden="true" />
          Padre, madre o tutor
        </div>
      </footer>
    </article>
  );
}
