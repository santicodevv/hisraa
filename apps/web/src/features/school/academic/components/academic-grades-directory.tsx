import { Plus, Users } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import type { EducationalStage } from "@/lib/api/types";
import {
  getEducationalStageMeta,
  getGradeCycleMeta,
  getGradeModalityMeta,
  getSchoolShiftMeta,
} from "../schemas/academic-schemas";
import { AcademicYearFilter } from "./academic-filters";
import type { AcademicState } from "../hooks/use-academic-workspace";
import type { SectionTutorEntry } from "../hooks/use-section-tutor";
import { SectionTutorSummary } from "./section-tutor-summary";
import { useTechnicalHidden } from "../../modules/technical-module-context";
import styles from "./academic.module.css";

type StageFilterValue = "all" | EducationalStage;

const STAGE_TABS: { value: StageFilterValue; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "EarlyChildhood", label: "Inicial" },
  { value: "Primary", label: "Primaria" },
  { value: "Secondary", label: "Secundaria" },
];

export function AcademicGradesDirectory({
  state: s,
  canManage,
  onManageTutor,
  tutors,
}: {
  state: AcademicState;
  canManage: boolean;
  onManageTutor?: (sectionId: string) => void;
  tutors?: Record<string, SectionTutorEntry>;
}) {
  const technicalHidden = useTechnicalHidden();
  const stageFilter = (s.stageFilter ?? "all") as StageFilterValue;
  const allGrades = s.overview.gradeLevels;
  const stageCounts: Record<StageFilterValue, number> = {
    all: allGrades.length,
    EarlyChildhood: allGrades.filter((g) => g.stage === "EarlyChildhood").length,
    Primary: allGrades.filter((g) => g.stage === "Primary").length,
    Secondary: allGrades.filter((g) => g.stage === "Secondary").length,
  };
  const grades = allGrades.filter((item) => stageFilter === "all" || item.stage === stageFilter);
  const grade =
    grades.find((item) => item.id === s.selectedGradeLevelId) ??
    allGrades.find((item) => item.id === s.selectedGradeLevelId);

  const countSectionsForGrade = (gradeId: string) =>
    s.overview.sections.filter(
      (sec) =>
        sec.gradeLevelId === gradeId &&
        (s.selectedAcademicYearId === "all" ||
          !s.selectedAcademicYearId ||
          sec.academicYearId === s.selectedAcademicYearId),
    ).length;

  const canCreateSection = Boolean(grade && s.activeAcademicYear && !s.activeAcademicYear.isClosed);

  const selectStage = (next: StageFilterValue) => {
    s.setStageFilter?.(next);
    const matching = allGrades.filter((item) => next === "all" || item.stage === next);
    if (matching.length && !matching.some((item) => item.id === s.selectedGradeLevelId)) {
      s.setSelectedGradeLevelId?.(matching[0].id);
    }
  };

  return (
    <div className={styles.gradesWrap}>
      <div className={styles.gradesToolbar}>
        <AcademicYearFilter state={s} />

        <fieldset className={styles.filterGroup}>
          <legend className="sr-only">Filtrar grados por nivel educativo</legend>
          {STAGE_TABS.map((tab) => {
            const active = stageFilter === tab.value;
            return (
              <label key={tab.value} className={styles.filterOption} data-active={active}>
                <input
                  type="radio"
                  name="academic-grade-stage"
                  value={tab.value}
                  checked={active}
                  onChange={() => selectStage(tab.value)}
                  className="sr-only"
                />
                <span>
                  {tab.label} ({stageCounts[tab.value]})
                </span>
              </label>
            );
          })}
        </fieldset>
      </div>

      <div className={styles.gradeLayout}>
        <section className={styles.surface} aria-label="Grados">
          <div className={styles.panelHeading}>
            <div className={styles.panelTitleGroup}>
              <h2 className={styles.panelTitle}>Grados</h2>
              <span className={styles.countPill}>{grades.length}</span>
            </div>
          </div>

          {!grades.length ? (
            <p className={styles.gradeEmpty}>No hay grados registrados en este nivel.</p>
          ) : (
            <div className={styles.gradeList}>
              {grades.map((item) => {
                const secCount = countSectionsForGrade(item.id);
                const selected = item.id === s.selectedGradeLevelId;
                return (
                  <button
                    type="button"
                    key={item.id}
                    className={styles.gradeItem}
                    aria-pressed={selected}
                    onClick={() => s.setSelectedGradeLevelId(item.id)}
                  >
                    <span className={styles.gradeItemTop}>
                      <span className={styles.gradeItemName}>{item.displayName}</span>
                      <span
                        className={styles.gradeItemCount}
                        data-has-sections={secCount > 0 || undefined}
                      >
                        {secCount} {secCount === 1 ? "sec." : "sec."}
                      </span>
                    </span>
                    <span className={styles.gradeItemMeta}>
                      {item.code} · {getEducationalStageMeta(item.stage).label}
                      {item.cycle ? ` · ${getGradeCycleMeta(item.cycle).label}` : ""}
                      {!technicalHidden && item.modality && item.modality !== "General"
                        ? ` · ${getGradeModalityMeta(item.modality).label}`
                        : ""}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className={styles.surface} aria-label="Secciones del grado">
          <header className={styles.panelHeading}>
            <div className="min-w-0">
              <h2 className={styles.panelTitle}>{grade?.displayName ?? "Secciones del grado"}</h2>
              <p className={styles.panelSubtitle}>
                {s.filteredSections.length} sección{s.filteredSections.length === 1 ? "" : "es"}
                {s.activeAcademicYear ? ` en ${s.activeAcademicYear.code}` : ""}
                {grade?.cycle ? ` · ${getGradeCycleMeta(grade.cycle).label}` : ""}
              </p>
            </div>
            {canManage && (
              <div className={styles.panelHeaderActions}>
                {grade && (
                  <div
                    className={styles.cardActionGroup}
                    role="group"
                    aria-label={`Acciones para ${grade.displayName}`}
                  >
                    <button
                      type="button"
                      className={styles.cardActionBtn}
                      disabled={s.isPending}
                      onClick={() => s.openEditGradeLevel(grade)}
                    >
                      Editar grado
                    </button>
                    <button
                      type="button"
                      className={styles.cardActionBtn}
                      data-danger="true"
                      disabled={s.isPending || s.deletion.isDeleting}
                      aria-label={`Eliminar grado ${grade.displayName}`}
                      onClick={() =>
                        s.deletion.request({
                          kind: "grade",
                          id: grade.id,
                          label: grade.displayName,
                        })
                      }
                    >
                      Eliminar grado
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  className={styles.compactPrimaryAction}
                  disabled={!canCreateSection}
                  onClick={() => s.toggleDrawer("section")}
                >
                  <Plus size={15} aria-hidden="true" />
                  Crear sección
                </button>
              </div>
            )}
          </header>

          {!s.filteredSections.length ? (
            <EmptyState
              variant="school"
              className="animate-fade-in-up flex-1"
              title={grade ? "Aún no hay secciones" : "Selecciona o registra un grado"}
              description={
                s.activeAcademicYear?.isClosed
                  ? "Este año está cerrado. Puedes consultar la estructura existente."
                  : "Crea la primera sección para asignar tutor, materias y estudiantes."
              }
              action={
                canManage && canCreateSection ? (
                  <button
                    type="button"
                    className={styles.primaryAction}
                    onClick={() => s.toggleDrawer("section")}
                  >
                    <Plus size={16} aria-hidden="true" />
                    Crear sección
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className={styles.sections}>
              {s.filteredSections.map((section, index) => {
                const occupancy = s.sectionCapacities?.find(
                  (item) => item.sectionId === section.id,
                );
                const sectionYearClosed =
                  s.overview.academicYears.find((year) => year.id === section.academicYearId)
                    ?.isClosed !== false;
                const shiftMeta = getSchoolShiftMeta(section.shift);
                const ratio = occupancy
                  ? Math.round(
                      (occupancy.activeEnrollmentsCount / Math.max(1, occupancy.capacity)) * 100,
                    )
                  : null;
                const occTone =
                  ratio === null
                    ? "normal"
                    : ratio >= 100
                      ? "full"
                      : ratio >= 90
                        ? "high"
                        : "normal";
                return (
                  <article
                    key={section.id}
                    className={styles.sectionCard}
                    style={{ animationDelay: `${Math.min(index, 8) * 25}ms` }}
                  >
                    <div className={styles.sectionHead}>
                      <div className={styles.sectionTitleRow}>
                        <h3 className={styles.sectionTitle}>Sección {section.code}</h3>
                        <span className={styles.shiftChip} data-shift={section.shift}>
                          {shiftMeta.shortLabel}
                        </span>
                      </div>
                      {canManage && (
                        <div
                          className={styles.cardActionGroup}
                          role="group"
                          aria-label={`Acciones para sección ${section.code}`}
                        >
                          {!sectionYearClosed && (
                            <button
                              type="button"
                              className={styles.cardActionBtn}
                              disabled={s.isPending}
                              aria-label={`Editar sección ${section.code}`}
                              onClick={() => s.openEditSection(section)}
                            >
                              Editar
                            </button>
                          )}
                          <button
                            type="button"
                            className={styles.cardActionBtn}
                            data-danger="true"
                            disabled={s.isPending || s.deletion.isDeleting}
                            aria-label={`Eliminar sección ${section.code}`}
                            onClick={() =>
                              s.deletion.request({
                                kind: "section",
                                id: section.id,
                                label: `${section.gradeLevelName} ${section.code}`,
                              })
                            }
                          >
                            Eliminar
                          </button>
                        </div>
                      )}
                    </div>

                    <SectionTutorSummary
                      entry={tutors?.[section.id]}
                      sectionLabel={`${section.gradeLevelName} ${section.code}`}
                      canManage={canManage && Boolean(onManageTutor)}
                      disabled={s.isPending || sectionYearClosed}
                      onManage={onManageTutor ? () => onManageTutor(section.id) : undefined}
                    />

                    <div className={styles.occupancyBox} data-tone={occTone}>
                      {occupancy ? (
                        <>
                          <div className={styles.occupancyMeta}>
                            <span className={styles.occupancyLabel}>
                              <Users size={12} aria-hidden="true" />
                              Ocupación
                            </span>
                            <strong>
                              {occupancy.activeEnrollmentsCount}/{occupancy.capacity}
                              <span> ({ratio}%)</span>
                            </strong>
                          </div>
                          <progress
                            value={occupancy.activeEnrollmentsCount}
                            max={Math.max(1, occupancy.capacity)}
                            aria-label={`Ocupación de la sección ${section.code}`}
                          />
                        </>
                      ) : (
                        <div className={styles.occupancyMeta}>
                          <span className={styles.occupancyLabel}>
                            <Users size={12} aria-hidden="true" />
                            Capacidad registrada
                          </span>
                          <strong>{section.capacity} cupos</strong>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
