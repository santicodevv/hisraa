import { Search } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { SchoolSidePanel } from "../../components/school-side-panel";
import { PLACEMENT_SOURCE_META } from "../../enrollments/schemas/placement-schemas";
import { cn } from "@/lib/utils";
import { seatsLabel, type CourseSummaryDto } from "../schemas/course-schemas";
import type { CoursePlacementState } from "../hooks/use-course-placement";
import styles from "./courses.module.css";

export function CourseAddStudentsPanel({
  course,
  state: p,
}: {
  course: CourseSummaryDto;
  state: CoursePlacementState;
}) {
  const allSelected = p.visible.length > 0 && p.visible.every((i) => p.selected.has(i.studentId));
  return (
    <SchoolSidePanel
      title="Agregar estudiantes"
      subtitle={course.label}
      busy={p.pending}
      onClose={p.close}
      onExitAnimationReady={p.registerExit}
      onSubmit={(event) => {
        event.preventDefault();
        p.submit();
      }}
      submitLabel={p.selectedCount ? `Agregar ${p.selectedCount}` : "Agregar"}
      submitDisabled={p.selectedCount === 0}
    >
      <div className={styles.seats}>
        <strong>{seatsLabel(p.remaining)}</strong>
        <span>{p.selectedCount} seleccionados</span>
      </div>
      <div className={styles.search} style={{ maxWidth: "none" }}>
        <Search size={16} aria-hidden="true" />
        <Input
          type="search"
          aria-label="Buscar estudiante por ubicar"
          placeholder="Buscar por nombre o código"
          value={p.query}
          onChange={(event) => p.setQuery(event.target.value)}
        />
      </div>
      {p.notice && <p className={styles.hint}>{p.notice}</p>}
      {p.visible.length === 0 ? (
        <p className="text-school-small text-school-secondary animate-fade-in-up">
          {p.query ? "Ningún estudiante coincide." : "No hay estudiantes por ubicar en este grado."}
        </p>
      ) : (
        <>
          <label className={cn(styles.meta, "flex cursor-pointer items-center gap-2")}>
            <Checkbox
              checked={allSelected}
              disabled={p.remaining === 0}
              onChange={p.toggleVisible}
              aria-label="Seleccionar visibles"
            />
            Seleccionar visibles
          </label>
          <ul className={styles.list}>
            {p.visible.map((item) => {
              const checked = p.selected.has(item.studentId);
              const source = PLACEMENT_SOURCE_META[item.source];
              return (
                <li key={item.studentId} className={cn(styles.row, checked && styles.rowSelected)}>
                  <label
                    className={cn(styles.rowMain, styles.pickRow, "flex-row items-center gap-3")}
                  >
                    <Checkbox
                      checked={checked}
                      disabled={!checked && p.remaining - p.selectedCount <= 0}
                      onChange={() => p.toggle(item.studentId)}
                    />
                    <span className={styles.rowMain}>
                      <span className={styles.rowName}>{item.studentFullName}</span>
                      <span className={styles.meta}>{item.studentCode}</span>
                    </span>
                  </label>
                  <div className={styles.badges}>
                    <Badge variant={source.variant}>{source.label}</Badge>
                    {item.isRepeatingGrade && <Badge variant="warning">Repite</Badge>}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </SchoolSidePanel>
  );
}
