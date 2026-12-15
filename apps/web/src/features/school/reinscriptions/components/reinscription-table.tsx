import { ChevronDown } from "lucide-react";
import { SchoolPagination } from "../../components/school-pagination";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { StudentIcon } from "../../students/components/student-icon";
import {
  RECOVERY_STATUS_META,
  REINSCRIPTION_DECISION_FILTER_OPTIONS,
  REINSCRIPTION_RESULT_FILTER_OPTIONS,
  REINSCRIPTION_RESULT_META,
  REINSCRIPTION_STATUS_META,
  formatPublishedPeriods,
  describeCarriedCount,
  formatSubjectScore,
  hasCarriedSubjects,
  hasRecovery,
  listCarryOverSubjects,
  type ReinscriptionDecisionFilter,
  type ReinscriptionResult,
  type ReinscriptionResultFilter,
  type ReinscriptionRowDto,
} from "../schemas/reinscription-schemas";
import type { ReinscriptionsWorkspaceState } from "../hooks/use-reinscriptions-workspace";
import styles from "./reinscriptions.module.css";

function SubjectsCell({
  row,
  result,
  open,
  onToggle,
}: {
  row: ReinscriptionRowDto;
  result: ReinscriptionResult;
  open: boolean;
  onToggle: () => void;
}) {
  const carried = listCarryOverSubjects(row, result);
  const detailId = `reinscription-subjects-${row.sourceEnrollmentId}`;
  const label =
    row.failedSubjectsCount === 0
      ? "Ninguna reprobada"
      : `${row.failedSubjectsCount} ${row.failedSubjectsCount === 1 ? "reprobada" : "reprobadas"}`;
  return (
    <div>
      <button
        type="button"
        className={styles.expander}
        aria-expanded={open}
        aria-controls={detailId}
        aria-label={`${label} de ${row.studentFullName}: ${open ? "ocultar" : "ver"} detalle`}
        disabled={!row.subjects.length}
        onClick={onToggle}
      >
        <span>
          {label}
          {row.incompleteSubjectsCount > 0 ? ` · ${row.incompleteSubjectsCount} incompletas` : ""}
        </span>
        {row.subjects.length > 0 && <ChevronDown size={16} className={styles.chevron} />}
      </button>
      <div id={detailId} className={styles.collapse} data-open={open}>
        <div className={styles.collapseInner} inert={!open}>
          <ul className={styles.subjects}>
            {row.subjects.map((subject) => {
              const periods = formatPublishedPeriods(subject);
              return (
                <li
                  key={subject.subjectId}
                  className={`${styles.subject} ${subject.isFailed ? styles.subjectFailed : ""}`}
                >
                  <span>{subject.subjectName}</span>
                  <span>
                    {formatSubjectScore(subject)}
                    {subject.recoveryStatus && (
                      <Badge
                        variant={RECOVERY_STATUS_META[subject.recoveryStatus].variant}
                        className={styles.recoveryChip}
                      >
                        {RECOVERY_STATUS_META[subject.recoveryStatus].label}
                        {subject.recoveryScore !== null
                          ? ` · ${subject.recoveryScore.toFixed(1)}`
                          : ""}
                      </Badge>
                    )}
                    {periods && <span className={styles.subjectIncomplete}> · {periods}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          {carried.length > 0 && (
            <p className={styles.carryNote}>
              Pasaría debiendo: {carried.map((subject) => subject.subjectName).join(", ")}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function ReinscriptionTable({ state: s }: { state: ReinscriptionsWorkspaceState }) {
  const sectionOptions = [{ value: "all", label: "Todos los cursos" }, ...s.sectionOptions];
  const busy = s.isPending;
  return (
    <section className={styles.directory} aria-label="Estudiantes a reinscribir" aria-busy={busy}>
      <div className={styles.filters}>
        <Select
          className={styles.filterSelect}
          aria-label="Filtrar por resultado"
          options={REINSCRIPTION_RESULT_FILTER_OPTIONS}
          value={s.resultFilter}
          onValueChange={(value) => s.setResultFilter(value as ReinscriptionResultFilter)}
        />
        <Select
          className={styles.filterSelect}
          aria-label="Filtrar por decisión"
          options={REINSCRIPTION_DECISION_FILTER_OPTIONS}
          value={s.decisionFilter}
          onValueChange={(value) => s.setDecisionFilter(value as ReinscriptionDecisionFilter)}
        />
        <Select
          className={styles.filterSelect}
          aria-label="Filtrar por curso"
          options={sectionOptions}
          value={s.sectionFilter}
          onValueChange={s.setSectionFilter}
        />
        <div className={styles.search}>
          <span className={styles.searchIcon}>
            <StudentIcon name="search" />
          </span>
          <Input
            aria-label="Buscar estudiantes"
            placeholder="Buscar por nombre o código"
            value={s.query}
            onChange={(event) => s.setQuery(event.target.value)}
          />
        </div>
      </div>
      {s.canManage && s.selected.size > 0 && (
        <div className={styles.bulkBar} role="status">
          <span>
            {s.selected.size} {s.selected.size === 1 ? "seleccionado" : "seleccionados"}
          </span>
          <Button size="sm" disabled={busy} onClick={s.reinscribeSelected}>
            Reinscribir seleccionados
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={s.markSelectedNotReturning}>
            Marcar no regresan
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={s.clearSelection}>
            Quitar selección
          </Button>
        </div>
      )}
      {s.blockMessage && (
        <Alert variant="warning" className={`${styles.banner} mx-5 mt-4`} role="alert">
          <AlertDescription>{s.blockMessage}</AlertDescription>
        </Alert>
      )}
      {!s.filtered.length ? (
        <EmptyState
          variant="school"
          className="animate-fade-in-up flex-1"
          icon={<StudentIcon name="empty-students" />}
          title={
            s.rows.length
              ? "Sin estudiantes coincidentes"
              : "No hay estudiantes en el año que termina"
          }
          description={
            s.rows.length
              ? "Prueba otros filtros o cambia la búsqueda."
              : "Elige otro año en «Año que termina» para ver a sus estudiantes."
          }
        />
      ) : (
        <Table className={`${styles.table} ${styles.responsiveTable}`}>
          <TableHeader className="school:bg-school-surface school:border-t-0">
            <TableRow>
              {s.canManage && (
                <TableHead>
                  <Checkbox
                    aria-label="Seleccionar todos los estudiantes visibles"
                    checked={s.allVisibleSelected}
                    disabled={busy}
                    onChange={s.toggleAllVisible}
                  />
                </TableHead>
              )}
              <TableHead>Estudiante</TableHead>
              <TableHead>Curso actual</TableHead>
              <TableHead>Materias reprobadas</TableHead>
              <TableHead>Resultado</TableHead>
              <TableHead>Grado destino</TableHead>
              <TableHead>Estado</TableHead>
              {s.canManage && (
                <TableHead>
                  <span className="sr-only">Acciones</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody key={s.paged.page}>
            {s.paged.items.map((row, index) => {
              const id = row.sourceEnrollmentId;
              const resolved = s.resolve(row);
              const meta = REINSCRIPTION_RESULT_META[row.computedResult];
              const status = REINSCRIPTION_STATUS_META[row.status ?? "Undecided"];
              const checked = s.selected.has(id);
              return (
                <TableRow
                  key={id}
                  className={`${styles.row} ${styles.rowEnter} ${checked ? styles.rowSelected : ""}`}
                  style={{ animationDelay: `${Math.min(index, 8) * 30}ms` }}
                >
                  {s.canManage && (
                    <TableCell>
                      <Checkbox
                        aria-label={`Seleccionar a ${row.studentFullName}`}
                        checked={checked}
                        disabled={busy}
                        onChange={() => s.toggleSelected(id)}
                      />
                    </TableCell>
                  )}
                  <TableCell>
                    <span className={styles.name}>{row.studentFullName}</span>
                    <p className={styles.meta}>{row.studentCode}</p>
                    {hasCarriedSubjects(row) && (
                      <Badge variant="warning" className={styles.debtChip}>
                        {describeCarriedCount(row.carriedSubjects.length)}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell data-label="Curso actual">
                    <span className={styles.name}>{row.sourceGradeLevelName}</span>
                    <p className={styles.meta}>{row.sourceSectionLabel}</p>
                  </TableCell>
                  <TableCell data-label="Materias reprobadas">
                    <SubjectsCell
                      row={row}
                      result={resolved.result}
                      open={s.expanded.has(id)}
                      onToggle={() => s.toggleExpanded(id)}
                    />
                  </TableCell>
                  <TableCell data-label="Resultado">
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                    {row.decisionSource === "Leader" && (
                      <>
                        <Badge variant="outline" className={styles.leaderBadge}>
                          Decidido por el encargado
                        </Badge>
                        {row.leaderNote && <p className={styles.meta}>{row.leaderNote}</p>}
                      </>
                    )}
                    {resolved.override && (
                      <p className={styles.meta}>
                        Ajustado: {REINSCRIPTION_RESULT_META[resolved.override].label}
                      </p>
                    )}
                  </TableCell>
                  <TableCell data-label="Grado destino">
                    {s.canManage ? (
                      <Select
                        className={styles.gradeSelect}
                        aria-label={`Grado destino de ${row.studentFullName}`}
                        options={s.gradeOptions}
                        value={resolved.gradeLevelId}
                        onValueChange={(value) => s.updateDraft(id, { targetGradeLevelId: value })}
                        searchable
                        searchPlaceholder="Buscar grado…"
                        placeholder="Elige el grado"
                        disabled={busy}
                      />
                    ) : (
                      <span>{s.gradeNames.get(resolved.gradeLevelId) ?? "—"}</span>
                    )}
                  </TableCell>
                  <TableCell data-label="Estado">
                    <Badge variant={status.variant}>{status.label}</Badge>
                  </TableCell>
                  {s.canManage && (
                    <TableCell>
                      <div className={styles.actions}>
                        {hasRecovery(row) && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            aria-label={`Registrar recuperación de ${row.studentFullName}`}
                            onClick={() => s.openRecovery(row)}
                          >
                            Recuperación
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          aria-label={`Ver detalle de ${row.studentFullName}`}
                          onClick={() => s.openPanel(row)}
                        >
                          Detalle
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      {s.paged.pages > 1 && (
        <SchoolPagination
          variant="school"
          page={s.paged.page}
          pages={s.paged.pages}
          total={s.paged.total}
          onPage={s.setPage}
        />
      )}
    </section>
  );
}
