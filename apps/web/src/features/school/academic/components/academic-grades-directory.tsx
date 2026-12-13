import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { AcademicIcon } from "./academic-icon";
import { Select } from "@/components/ui/select";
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
import styles from "./academic.module.css";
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
  const grades = s.overview.gradeLevels.filter(
    (item) => s.gradeFilterId === "all" || item.id === s.gradeFilterId,
  );
  const grade = s.overview.gradeLevels.find((item) => item.id === s.selectedGradeLevelId);
  return (
    <>
      <div className={styles.filters}>
        <AcademicYearFilter state={s} />
        <Select
          aria-label="Filtrar grado"
          leadingLabel="Grado"
          value={s.gradeFilterId}
          onValueChange={(value) => {
            s.setGradeFilterId(value);
            s.setSelectedGradeLevelId(
              value === "all" ? (s.overview.gradeLevels[0]?.id ?? "") : value,
            );
          }}
          options={[
            { value: "all", label: "Todos los grados" },
            ...s.overview.gradeLevels.map((item) => ({ value: item.id, label: item.displayName })),
          ]}
        />
      </div>
      <div className={styles.gradeLayout}>
        <section className={styles.surface} aria-label="Grados">
          <div className={styles.panelHeading}>
            <div>
              <h2 className="text-school-card">Grados</h2>
              <p className="text-school-small text-school-secondary mt-1">
                {grades.length} grado{grades.length === 1 ? "" : "s"} registrado
                {grades.length === 1 ? "" : "s"}
              </p>
            </div>
          </div>
          <div className={styles.gradeList}>
            {grades.map((item) => (
              <button
                type="button"
                key={item.id}
                className={"ui-button " + styles.gradeItem}
                aria-pressed={item.id === s.selectedGradeLevelId}
                onClick={() => s.setSelectedGradeLevelId(item.id)}
              >
                <span className="text-school-button block font-semibold">{item.displayName}</span>
                <span className="text-school-label text-school-secondary mt-1 block">
                  {item.code} · {getEducationalStageMeta(item.stage).label}
                  {item.cycle ? ` · ${getGradeCycleMeta(item.cycle).label}` : ""}
                  {item.modality && item.modality !== "General"
                    ? ` · ${getGradeModalityMeta(item.modality).label}`
                    : ""}
                </span>
              </button>
            ))}
            {!grades.length && (
              <p className="text-school-secondary text-school-small p-3">
                No hay grados registrados.
              </p>
            )}
          </div>
        </section>
        <section className={styles.surface} aria-label="Secciones del grado">
          <header className={styles.panelHeading}>
            <div>
              <h2 className="text-school-card">{grade?.displayName ?? "Secciones del grado"}</h2>
              <p className="text-school-small text-school-secondary mt-1">
                {s.filteredSections.length} sección{s.filteredSections.length === 1 ? "" : "es"}
                {s.activeAcademicYear ? " en " + s.activeAcademicYear.code : ""}
              </p>
            </div>
            {canManage && (
              <div className="flex flex-wrap items-center gap-2">
                {grade && (
                  <Button
                    variant="outline"
                    disabled={s.isPending}
                    onClick={() => s.openEditGradeLevel(grade)}
                  >
                    Editar grado
                  </Button>
                )}
                {grade && (
                  <Button
                    variant="outline"
                    disabled={s.isPending || s.deletion.isDeleting}
                    aria-label={`Eliminar grado ${grade.displayName}`}
                    onClick={() =>
                      s.deletion.request({ kind: "grade", id: grade.id, label: grade.displayName })
                    }
                  >
                    Eliminar grado
                  </Button>
                )}
                <Button
                  variant="outline"
                  disabled={!grade || !s.activeAcademicYear || s.activeAcademicYear.isClosed}
                  onClick={() => s.toggleDrawer("section")}
                >
                  <AcademicIcon name="plus-dark" />
                  Crear sección
                </Button>
              </div>
            )}
          </header>
          {!s.filteredSections.length ? (
            <EmptyState
              variant="school"
              title={grade ? "Aún no hay secciones" : "Selecciona o registra un grado"}
              description={
                s.activeAcademicYear?.isClosed
                  ? "Este año está cerrado. Puedes consultar la estructura existente."
                  : "Las secciones pertenecen a un grado y un año escolar."
              }
            />
          ) : (
            <div className={styles.sections}>
              {s.filteredSections.map((section) => {
                const occupancy = s.sectionCapacities?.find(
                  (item) => item.sectionId === section.id,
                );
                return (
                  <article key={section.id} className={styles.section}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-school-card">Sección {section.code}</h3>
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary">
                          {getSchoolShiftMeta(section.shift).shortLabel}
                        </Badge>
                        {canManage &&
                          s.overview.academicYears.find(
                            (year) => year.id === section.academicYearId,
                          )?.isClosed === false && (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={s.isPending}
                              aria-label={`Editar sección ${section.code}`}
                              onClick={() => s.openEditSection(section)}
                            >
                              Editar
                            </Button>
                          )}
                        {canManage && (
                          <Button
                            variant="outline"
                            size="sm"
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
                          </Button>
                        )}
                      </div>
                    </div>
                    <p className="text-school-small text-school-secondary mt-3">
                      Año escolar {section.academicYearCode}
                    </p>
                    <SectionTutorSummary
                      entry={tutors?.[section.id]}
                      sectionLabel={`${section.gradeLevelName} ${section.code}`}
                      canManage={canManage && !!onManageTutor}
                      disabled={
                        s.isPending ||
                        s.overview.academicYears.find((year) => year.id === section.academicYearId)
                          ?.isClosed !== false
                      }
                      onManage={onManageTutor ? () => onManageTutor(section.id) : undefined}
                    />
                    <div className="mt-4 flex items-center gap-2">
                      {occupancy ? (
                        <>
                          <progress
                            value={occupancy.activeEnrollmentsCount}
                            max={Math.max(1, occupancy.capacity)}
                            aria-label={`Ocupación de la sección ${section.code}`}
                          />
                          <span className="text-school-label text-school-secondary shrink-0">
                            {occupancy.activeEnrollmentsCount}/{occupancy.capacity}
                          </span>
                        </>
                      ) : (
                        <p className="text-school-label text-school-secondary">
                          Capacidad registrada: {section.capacity}
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
