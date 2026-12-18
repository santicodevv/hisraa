import Link from "next/link";
import { Select } from "@/components/ui/select";
import {
  useDashboardSection,
  type SectionOccupancySegment,
} from "../../hooks/use-school-dashboard";
import type { SchoolDashboardSection } from "../../schemas/school-dashboard-types";
import { SchoolHomePanel } from "./school-home-panel";
import styles from "./school-home.module.css";

const numberFormat = new Intl.NumberFormat("es-DO");

export function SchoolHomeSections({
  sections,
  available,
  allowed,
  canReadCourses,
}: {
  sections: readonly SchoolDashboardSection[];
  available: boolean;
  allowed: boolean;
  canReadCourses: boolean;
}) {
  const { section, setSectionId, hoveredSegment, setHoveredSegment } =
    useDashboardSection(sections);
  const occupiedPercentage =
    section && section.capacity > 0
      ? Math.min(100, Math.round((section.activeEnrollmentsCount * 100) / section.capacity))
      : 0;
  const availablePercentage = Math.max(0, 100 - occupiedPercentage);

  const tooltipText =
    section && hoveredSegment === "occupied"
      ? `Ocupados: ${numberFormat.format(section.activeEnrollmentsCount)} de ${numberFormat.format(section.capacity)} (${numberFormat.format(occupiedPercentage)} %)`
      : section && hoveredSegment === "available"
        ? `Disponibles: ${numberFormat.format(section.availableSeats)} de ${numberFormat.format(section.capacity)} (${numberFormat.format(availablePercentage)} %)`
        : "";

  function activate(segment: SectionOccupancySegment) {
    setHoveredSegment(segment);
  }

  function clear() {
    setHoveredSegment(null);
  }

  return (
    <SchoolHomePanel
      title="Ocupación por sección"
      actions={
        allowed &&
        section &&
        canReadCourses && (
          <Link className={styles.panelLink} href="/academic/courses">
            Ver cursos
          </Link>
        )
      }
    >
      {allowed && section ? (
        <>
          {sections.length > 1 ? (
            <Select
              aria-label="Sección del resumen"
              value={section.sectionId}
              options={sections.map((item) => ({
                value: item.sectionId,
                label: item.gradeLevelName + " " + item.sectionCode,
              }))}
              onValueChange={setSectionId}
              className={styles.sectionSelect}
            />
          ) : (
            <p className={styles.panelDescription}>
              {section.gradeLevelName} {section.sectionCode}
            </p>
          )}
          <div className={styles.distribution} key={section.sectionId}>
            <div
              className={styles.ring}
              data-hovered={hoveredSegment ?? undefined}
              onPointerLeave={clear}
            >
              <svg
                viewBox="0 0 100 100"
                role="group"
                aria-label="Distribución de cupos por sección"
              >
                {availablePercentage > 0 && (
                  <circle
                    cx="50"
                    cy="50"
                    r="41"
                    pathLength="100"
                    fill="none"
                    strokeDasharray={`${availablePercentage} 100`}
                    strokeDashoffset={-occupiedPercentage}
                    className={styles.ringSegmentAvailable}
                    data-active={hoveredSegment === "available"}
                    data-dimmed={hoveredSegment === "occupied"}
                    tabIndex={0}
                    role="button"
                    aria-label={`Disponibles: ${numberFormat.format(section.availableSeats)} de ${numberFormat.format(section.capacity)} (${numberFormat.format(availablePercentage)} %)`}
                    onPointerEnter={() => activate("available")}
                    onFocus={() => activate("available")}
                    onBlur={clear}
                  />
                )}
                {occupiedPercentage > 0 && (
                  <circle
                    cx="50"
                    cy="50"
                    r="41"
                    pathLength="100"
                    fill="none"
                    strokeDasharray={`${occupiedPercentage} 100`}
                    strokeDashoffset={0}
                    className={styles.ringSegmentOccupied}
                    data-active={hoveredSegment === "occupied"}
                    data-dimmed={hoveredSegment === "available"}
                    tabIndex={0}
                    role="button"
                    aria-label={`Ocupados: ${numberFormat.format(section.activeEnrollmentsCount)} de ${numberFormat.format(section.capacity)} (${numberFormat.format(occupiedPercentage)} %)`}
                    onPointerEnter={() => activate("occupied")}
                    onFocus={() => activate("occupied")}
                    onBlur={clear}
                  />
                )}
              </svg>
              <strong aria-label={occupiedPercentage + " por ciento de ocupación"}>
                {numberFormat.format(
                  hoveredSegment === "available" ? availablePercentage : occupiedPercentage,
                )}{" "}
                %
              </strong>
              <span
                role="tooltip"
                className={styles.ringTooltip}
                data-visible={Boolean(hoveredSegment)}
                aria-hidden={!hoveredSegment}
              >
                {tooltipText}
              </span>
            </div>
            <dl className={styles.legend}>
              <div
                className={styles.legendRow}
                data-active={hoveredSegment === "occupied"}
                onPointerEnter={() => activate("occupied")}
                onPointerLeave={clear}
              >
                <dt>Ocupados</dt>
                <dd>{numberFormat.format(section.activeEnrollmentsCount)}</dd>
              </div>
              <div
                className={styles.legendRow}
                data-active={hoveredSegment === "available"}
                onPointerEnter={() => activate("available")}
                onPointerLeave={clear}
              >
                <dt>Disponibles</dt>
                <dd>{numberFormat.format(section.availableSeats)}</dd>
              </div>
            </dl>
          </div>
        </>
      ) : (
        <p className={styles.panelDescription}>
          {!allowed
            ? "Sin permiso para consultar secciones."
            : available
              ? "No hay secciones para este año escolar."
              : "Información de secciones no disponible."}
        </p>
      )}
    </SchoolHomePanel>
  );
}
