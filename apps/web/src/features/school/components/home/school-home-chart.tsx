import { ChartNoAxesCombined } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { getEnrollmentTrend, useEnrollmentRange } from "../../hooks/use-school-dashboard";
import type { SchoolDashboardMonth } from "../../schemas/school-dashboard-types";
import { SchoolHomePanel } from "./school-home-panel";
import styles from "./school-home.module.css";

const ranges = [
  { size: 3, label: "3M", name: "3 meses" },
  { size: 6, label: "6M", name: "6 meses" },
  { size: 12, label: "Año", name: "Año completo" },
] as const;
const numberFormat = new Intl.NumberFormat("es-DO");

function buildSmoothPath(points: readonly { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  let path = `M${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length; index += 1) {
    const prev = points[index - 1];
    const curr = points[index];
    const mid = (prev.x + curr.x) / 2;
    path += ` C${mid} ${prev.y} ${mid} ${curr.y} ${curr.x} ${curr.y}`;
  }
  return path;
}

export function SchoolHomeChart({
  chart,
  available,
  noYear,
  allowed,
  canOrganize,
}: {
  chart: readonly SchoolDashboardMonth[];
  available: boolean;
  noYear: boolean;
  allowed: boolean;
  canOrganize: boolean;
}) {
  const [range, setRange] = useEnrollmentRange();
  const showChart = allowed && available && chart.length > 0;
  const trend = showChart ? getEnrollmentTrend(chart, range) : [];
  const step = Math.max(1, Math.ceil(Math.max(0, ...trend.map((item) => item.total)) / 4));
  const points = trend.map((item, index) => ({
    ...item,
    x: (index * 100) / Math.max(1, trend.length - 1),
    y: 100 - (item.total * 100) / (step * 4),
  }));
  const curvePath = buildSmoothPath(points);

  return (
    <SchoolHomePanel
      title="Matrículas acumuladas"
      description="Evolución durante el año escolar"
      actions={
        showChart && (
          <div className={styles.ranges} role="group" aria-label="Período del gráfico">
            {ranges.map(({ size, label, name }) => (
              <button
                key={size}
                type="button"
                aria-label={name}
                aria-pressed={range === size}
                onClick={() => setRange(size)}
              >
                {label}
              </button>
            ))}
          </div>
        )
      }
    >
      {showChart ? (
        <div className={styles.plot} key={range}>
          {[4, 3, 2, 1, 0].map((level) => (
            <div
              className={styles.gridline}
              key={level}
              style={{ top: (4 - level) * 25 + "%" }}
              aria-hidden="true"
            >
              <span>{numberFormat.format(level * step)}</span>
            </div>
          ))}
          <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
            <path d={curvePath + " V100 H0 Z"} fill="var(--home-tint)" fillOpacity=".76" />
            <path
              d={curvePath}
              className={styles.trendLine}
              fill="none"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {points.map(({ key, label, total, x, y }, index) => (
            <div key={key}>
              <button
                type="button"
                className={styles.point}
                style={{ left: x + "%", top: y + "%" }}
                data-edge={x < 15 ? "start" : x > 85 ? "end" : undefined}
                aria-label={label + ": " + numberFormat.format(total) + " matrículas acumuladas"}
                onClick={(event) => event.currentTarget.focus()}
              >
                <span aria-hidden="true">
                  {label}: {numberFormat.format(total)}
                </span>
              </button>
              <span
                className={styles.month}
                style={{ left: x + "%" }}
                data-alternate={index % 2 === 1 && range === 12}
                aria-hidden="true"
              >
                {label}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className={styles.emptyChart}>
          <span className={styles.emptyIcon}>
            <ChartNoAxesCombined size={22} aria-hidden="true" />
          </span>
          <div>
            <h3>
              {!allowed
                ? "Sin permiso para consultar matrículas"
                : noYear
                  ? "Aún no hay años escolares"
                  : "Información no disponible"}
            </h3>
            <p className={styles.panelDescription}>
              {allowed &&
                (noYear
                  ? "Organiza el año escolar para comenzar a matricular estudiantes."
                  : "Consulta los avisos de la página.")}
            </p>
          </div>
          {noYear && canOrganize && (
            <ButtonLink variant="outline" href="/academic/years">
              Organizar el año
            </ButtonLink>
          )}
        </div>
      )}
    </SchoolHomePanel>
  );
}
