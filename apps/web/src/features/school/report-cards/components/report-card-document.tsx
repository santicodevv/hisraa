"use client";
import { cn } from "@/lib/utils";
import { institutionLogoUrl } from "../../api/school-api";
import { useInstitutionLogo } from "../../hooks/use-institution-logo";
import {
  formatScore,
  periodLabel,
  reportCardTitle,
  schoolYearLabel,
  type ReportCardDocumentDto,
  type ReportCardExamDto,
  type ReportCardRowDto,
} from "../schemas/report-card-schemas";
import styles from "./report-card-document.module.css";

const COLUMNS = ["p1", "p2", "p3", "p4", "final"] as const;
const EXAMS = [
  { name: "Completiva", columns: ["50% C.F.", "C.P.C.", "50% C.P.C.", "C.C."] },
  { name: "Extraordinaria", columns: ["30% C.F.", "C.P.EX.", "70% C.P.EX.", "C.EX."] },
];

/** En el registro impreso una nota que falta queda en blanco. */
const cell = (value: number | null | undefined) => (value == null ? "" : formatScore(value));

function ExamCells({ exam, failed }: { exam?: ReportCardExamDto | null; failed: boolean }) {
  return (
    <>
      <td className={styles.exam}>{cell(exam?.finalShare)}</td>
      <td className={styles.exam}>{cell(exam?.examScore)}</td>
      <td className={styles.exam}>{cell(exam?.examShare)}</td>
      <td className={cn(styles.exam, styles.judged, failed && styles.failing)}>
        {cell(exam?.result)}
      </td>
    </>
  );
}

function ScoreRows({ rows, judged }: { rows: ReportCardRowDto[]; judged: string }) {
  return rows.map((row) => (
    <tr key={row.subjectName}>
      <th scope="row">{row.subjectName}</th>
      {COLUMNS.map((column) => (
        <td
          key={column}
          className={cn(
            column === judged && styles.judged,
            column === judged && !row.isPassing && styles.failing,
          )}
        >
          {cell(row[column])}
        </td>
      ))}
      <ExamCells exam={row.recovery?.completive} failed={false} />
      <ExamCells exam={row.recovery?.extraordinary} failed={row.recovery?.status === "Failed"} />
    </tr>
  ));
}

function SchoolLogo() {
  const { imageRef: compactRef, ...compact } = useInstitutionLogo(
    institutionLogoUrl(undefined, "compact"),
    "compact",
  );
  const { imageRef: fullRef, ...full } = useInstitutionLogo(institutionLogoUrl(), "full");
  // Igual que el PDF: primero el compacto, luego el horizontal y, sin logo, solo el nombre.
  const useCompact = compact.status !== "failed";
  const logo = useCompact ? compact : full;
  if (!logo.url || logo.status === "failed") return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- El logo privado llega por el BFF con la sesión del usuario.
    <img
      key={logo.url}
      ref={useCompact ? compactRef : fullRef}
      src={logo.url}
      alt=""
      className={styles.logo}
      data-pending={logo.status === "pending"}
      onLoad={logo.onLoad}
      onError={logo.onError}
    />
  );
}

/** Boletín en pantalla: la misma hoja horizontal, con el mismo contenido y orden que el PDF. */
export function ReportCardDocument({ document: d }: { document: ReportCardDocumentDto }) {
  // El color de reprobado corresponde a la última nota del boletín.
  const judged = d.periodCode.toLowerCase();
  const hasRecoveries = [...d.subjects, ...d.technicalSubjects].some((row) => row.recovery);
  const meta = [
    d.centerCode && `Código MINERD ${d.centerCode}`,
    d.address,
    d.shiftLabel && `Tanda ${d.shiftLabel.toLowerCase()}`,
  ].filter(Boolean);
  return (
    <article className={styles.frame} aria-label={`Boletín de ${d.studentFullName}`}>
      <div className={styles.sheet} data-recoveries={hasRecoveries}>
        <header className={styles.head}>
          <SchoolLogo />
          <strong>{d.institutionName}</strong>
          <span>{meta.join(" · ")}</span>
          <b>{reportCardTitle(d.periodCode)}</b>
        </header>

        <dl className={styles.identity}>
          <div>
            <dt>Alumno/a:</dt>
            <dd>{d.studentFullName}</dd>
          </div>
          <div>
            <dt>Código:</dt>
            <dd>{d.studentCode}</dd>
          </div>
          <div>
            <dt>Grado:</dt>
            <dd>{d.sectionLabel}</dd>
          </div>
        </dl>

        <table className={styles.grid}>
          <colgroup>
            <col className={styles.subjectColumn} />
            <col span={COLUMNS.length} />
            <col span={8} className={cn(styles.exam, styles.examColumn)} />
          </colgroup>
          <thead>
            <tr>
              <th colSpan={6} className={styles.year}>
                Calificación del {schoolYearLabel(d.academicYearName)}
              </th>
              {EXAMS.map((exam) => (
                <th
                  key={exam.name}
                  colSpan={4}
                  rowSpan={2}
                  className={cn(styles.year, styles.exam)}
                >
                  Calificación
                  <br />
                  {exam.name}
                </th>
              ))}
            </tr>
            <tr>
              <th rowSpan={2} scope="col" className={styles.subject}>
                Asignaturas
              </th>
              <th colSpan={4}>Calificaciones parciales</th>
              <th rowSpan={2} scope="col">
                C.F.
              </th>
            </tr>
            <tr>
              {["P1", "P2", "P3", "P4"].map((label) => (
                <th key={label} scope="col">
                  {label}
                </th>
              ))}
              {EXAMS.flatMap((exam) => exam.columns).map((label) => (
                <th key={label} scope="col" className={cn(styles.exam, styles.small)}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <ScoreRows rows={d.subjects} judged={judged} />
          </tbody>
          {d.technicalSubjects.length > 0 && (
            <tbody>
              <tr>
                <th colSpan={6} scope="rowgroup" className={styles.modules}>
                  Módulos formativos{d.technicalTrackName && ` — ${d.technicalTrackName}`}
                </th>
                <td colSpan={8} className={cn(styles.modules, styles.exam)} />
              </tr>
              <ScoreRows rows={d.technicalSubjects} judged={judged} />
            </tbody>
          )}
        </table>

        <p className={styles.summary}>
          <strong>
            {d.periodCode === "FINAL"
              ? "Promedio final"
              : `Promedio de ${periodLabel(d.periodCode)}`}
            : {formatScore(d.average)}
          </strong>
          <span>Mínimo para aprobar: {formatScore(d.minPassingScore)}</span>
        </p>
        <p className={styles.legend}>
          C.F.: calificación final
          <span>
            {" "}
            · C.P.C.: prueba completiva · C.C.: calificación completiva · C.P.EX.: prueba
            extraordinaria · C.EX.: calificación extraordinaria
          </span>
        </p>

        <div className={styles.observation}>
          <strong>Observación del maestro/a guía:</strong>
          <p>{d.observation}</p>
        </div>

        <footer className={styles.signatures}>
          <div>
            <strong>Maestro/a guía</strong>
            {d.tutorName}
          </div>
          <div>
            <strong>Secretaría docente</strong>
          </div>
        </footer>
      </div>
    </article>
  );
}
