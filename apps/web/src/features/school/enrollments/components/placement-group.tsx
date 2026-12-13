import { ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select } from "@/components/ui/select";
import {
  PLACEMENT_RESULT_META,
  PLACEMENT_SOURCE_META,
  remainingSeats,
  type PlacementCandidateDto,
  type PlacementGradeGroup,
} from "../schemas/placement-schemas";
import type { PlacementsState } from "../hooks/use-placements";
import { cn } from "@/lib/utils";
import styles from "./placements.module.css";

function PlacementRow({
  candidate,
  group,
  index,
  state: p,
}: {
  candidate: PlacementCandidateDto;
  group: PlacementGradeGroup;
  index: number;
  state: PlacementsState;
}) {
  const draft = p.drafts[candidate.studentId] ?? "";
  const options = [
    { value: "", label: "Sin asignar" },
    ...group.sections.map((section) => {
      const left = remainingSeats(section, p.counts);
      return {
        value: section.sectionId,
        label: `${section.sectionCode} · ${left} ${left === 1 ? "cupo" : "cupos"}`,
        disabled: left <= 0 && draft !== section.sectionId,
      };
    }),
  ];
  const source = PLACEMENT_SOURCE_META[candidate.source];
  const result = candidate.promotionResult
    ? PLACEMENT_RESULT_META[candidate.promotionResult]
    : null;
  const selected = p.selected.has(candidate.studentId);
  return (
    <li
      className={cn(styles.row, selected && styles.rowSelected)}
      style={{ animationDelay: `${Math.min(index, 10) * 20}ms` }}
    >
      {p.canPlace && (
        <Checkbox
          aria-label={`Seleccionar a ${candidate.studentFullName}`}
          checked={selected}
          onChange={() => p.toggleSelected(candidate.studentId)}
        />
      )}
      <div className={styles.person}>
        <span className={styles.name}>{candidate.studentFullName}</span>
        <span className={styles.meta}>
          {candidate.studentCode}
          {candidate.source === "Admission" && candidate.previousSchoolName
            ? ` · Procede de ${candidate.previousSchoolName}`
            : ""}
        </span>
      </div>
      <div className={styles.badges}>
        <Badge variant={source.variant}>{source.label}</Badge>
        {result && <Badge variant={result.variant}>{result.label}</Badge>}
        {candidate.isRepeatingGrade && !result && <Badge variant="warning">Repite</Badge>}
      </div>
      <Select
        className={styles.sectionSelect}
        aria-label={`Sección para ${candidate.studentFullName}`}
        options={options}
        value={draft}
        placeholder="Elegir sección"
        disabled={!p.canPlace || p.isPending || !group.sections.length}
        onValueChange={(value) => p.assign(candidate.studentId, value)}
      />
    </li>
  );
}

export function PlacementGroup({
  group,
  index,
  state: p,
}: {
  group: PlacementGradeGroup;
  index: number;
  state: PlacementsState;
}) {
  const open = !p.collapsed.has(group.gradeLevelId);
  const bodyId = `placement-group-${group.gradeLevelId}`;
  const drafted = group.candidates.filter((item) => p.drafts[item.studentId]).length;
  const allSelected = group.candidates.every((item) => p.selected.has(item.studentId));
  const total = group.candidates.length;
  return (
    <section
      className={styles.group}
      aria-label={`Por ubicar en ${group.gradeLevelName}`}
      style={{ animationDelay: `${Math.min(index, 6) * 40}ms` }}
    >
      <header className={styles.groupHeader}>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => p.toggleCollapsed(group.gradeLevelId)}
        >
          <ChevronDown size={18} className={styles.chevron} aria-hidden="true" />
          <span>{group.gradeLevelName}</span>
          <span className={styles.toggleMeta}>
            {total} por ubicar{drafted ? ` · ${drafted} con sección` : ""}
          </span>
        </button>
        {p.canPlace && (
          <div className={styles.bulk}>
            <label className={styles.selectAll}>
              <Checkbox
                checked={allSelected}
                onChange={() => p.toggleGradeSelection(group)}
                aria-label={`Seleccionar todos en ${group.gradeLevelName}`}
              />
              Seleccionar todos
            </label>
            <Button
              variant="outline"
              size="sm"
              disabled={p.isPending || !group.sections.length}
              onClick={() => p.distributeGrade(group)}
            >
              Repartir en secciones
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={
                p.isPending ||
                (!drafted && !group.candidates.some((c) => p.selected.has(c.studentId)))
              }
              onClick={() => p.clearGrade(group)}
            >
              Limpiar
            </Button>
          </div>
        )}
      </header>
      <div id={bodyId} className={styles.collapse} data-open={open}>
        <div className={styles.collapseInner} inert={!open}>
          <div className={styles.rows}>
            {!group.sections.length && (
              <p className={styles.notice}>
                Este grado aún no tiene secciones en el año seleccionado.
              </p>
            )}
            <ul>
              {group.candidates.map((candidate, rowIndex) => (
                <PlacementRow
                  key={candidate.studentId}
                  candidate={candidate}
                  group={group}
                  index={rowIndex}
                  state={p}
                />
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
