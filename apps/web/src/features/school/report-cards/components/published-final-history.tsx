import { FileDown, Search } from "lucide-react";
import { Button, buttonStyles } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import type { ReportCardSnapshotDto } from "@/lib/api/types";
import { SchoolPagination } from "../../components/school-pagination";
import { SchoolSidePanel } from "../../components/school-side-panel";
import { snapshotPdfUrl } from "../api/final-review-api";
import { usePublishedFinalHistory } from "../hooks/use-published-final-history";
import { GRADING_PERIODS } from "../../grading/schemas/grading-types";
import styles from "../../components/academic-workflow.module.css";

export function PublishedFinalHistory({
  snapshots,
  canReviewCurrent,
}: {
  snapshots: readonly ReportCardSnapshotDto[];
  canReviewCurrent: boolean;
}) {
  const s = usePublishedFinalHistory(snapshots);
  return (
    <section className={styles.surface} aria-label="Historial de boletas finales">
      <header className={styles.toolbar}>
        <div>
          <h2 className="text-school-card font-semibold">Boletas finales publicadas</h2>
          <p className="text-school-small text-school-secondary mt-1">
            Versiones emitidas que conservan su contenido original.
          </p>
          {!canReviewCurrent && (
            <p className="text-school-small text-school-secondary mt-2">
              La revisión actual está pendiente. Puedes consultar las boletas emitidas
              anteriormente.
            </p>
          )}
        </div>
      </header>
      <div className={styles.toolbar}>
        <div className={styles.search}>
          <Search aria-hidden="true" />
          <Input
            type="search"
            aria-label="Buscar boletas publicadas"
            placeholder="Buscar estudiante o código"
            value={s.query}
            onChange={(event) => s.setQuery(event.target.value)}
          />
        </div>
        <span className="text-school-small text-school-secondary" role="status">
          {s.list.total} versiones
        </span>
      </div>
      {!s.list.total ? (
        <EmptyState variant="school" title="Sin boletas coincidentes" />
      ) : (
        <ul className={styles.list}>
          {s.list.rows.map((snapshot) => (
            <li className={styles.row} key={snapshot.id}>
              <div>
                <h3 className="text-school-button font-semibold">{snapshot.studentFullName}</h3>
                <p className="text-school-label text-school-secondary mt-1">
                  {snapshot.studentCode} ·{" "}
                  {new Date(snapshot.publishedAtUtc).toLocaleDateString("es-DO")}
                </p>
              </div>
              <Badge variant="success">Versión {snapshot.versionNumber}</Badge>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={snapshotPdfUrl(snapshot.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonStyles({ variant: "outline", size: "sm" })}
                >
                  <FileDown aria-hidden="true" />
                  Descargar PDF
                </a>
                <Button variant="outline" size="sm" onClick={() => s.open(snapshot.id)}>
                  Consultar boleta
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {s.list.pages > 1 && <SchoolPagination variant="school" {...s.list} onPage={s.setPage} />}
      {s.selected && (
        <SchoolSidePanel
          title={s.payload?.studentFullName ?? "Nombre no disponible en la instantánea"}
          subtitle={`Boleta final · versión ${s.selected.versionNumber}`}
          busy={false}
          onClose={s.close}
          onSubmit={(event) => event.preventDefault()}
          submitLabel="Cerrar"
          hideSubmit
        >
          {!s.payload ? (
            <EmptyState
              variant="school"
              title="No se pudo interpretar esta versión"
              description="La instantánea publicada permanece conservada. Solicita una revisión de su formato."
            />
          ) : (
            <>
              <p className="text-school-small text-school-secondary">
                {s.payload.academicYearName ?? "Año no disponible"} ·{" "}
                {s.payload.sectionLabel ?? "Sección no disponible"}
              </p>
              <p className="text-school-label text-school-secondary">
                {s.payload.studentCode ?? "Código no disponible"} ·{" "}
                {s.payload.policyName ?? "Política no disponible en la instantánea"}
              </p>
              <div className={styles.matrix}>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Materia</TableHead>
                      {s.payload.kind === "annual" &&
                        GRADING_PERIODS.map((period) => (
                          <TableHead key={period}>{period}</TableHead>
                        ))}
                      <TableHead>Final publicada</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {s.payload.subjects.map((subject) => (
                      <TableRow key={subject.subjectId}>
                        <TableCell>{subject.subjectName ?? "Nombre no disponible"}</TableCell>
                        {s.payload?.kind === "annual" &&
                          GRADING_PERIODS.map((period) => (
                            <TableCell key={period}>
                              {subject.periodScores[period] ?? "—"}
                            </TableCell>
                          ))}
                        <TableCell>{subject.finalScore ?? "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <p className="text-school-small text-school-secondary">
                Publicó: {s.selected.publishedByDisplayName} ·{" "}
                {new Date(s.selected.publishedAtUtc).toLocaleString("es-DO")}
              </p>
              {s.selected.correctionReason && (
                <p className="text-school-small">
                  Motivo de rectificación: {s.selected.correctionReason}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-school-label text-school-muted">
                  Esta versión no modifica la revisión actual ni se actualiza al corregir otros
                  períodos.
                </p>
                <a
                  href={snapshotPdfUrl(s.selected.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonStyles({ variant: "outline", size: "sm" })}
                >
                  <FileDown aria-hidden="true" />
                  Descargar PDF
                </a>
              </div>
            </>
          )}
        </SchoolSidePanel>
      )}
    </section>
  );
}
