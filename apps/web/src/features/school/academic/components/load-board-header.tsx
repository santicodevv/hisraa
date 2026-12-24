import { CircleAlert, CircleCheck, Search } from "lucide-react";
import { TEACHER_LOAD_FILTERS, type BoardSummary } from "../schemas/teacher-load";
import type { LoadBoardFilters } from "../hooks/use-load-board";
import academic from "./academic.module.css";
import styles from "./teacher-load.module.css";

/** Buscador, filtro de avance y aviso del año; igual en «Por curso» y en «Técnicas». */
export function LoadBoardHeader({
  name,
  filters,
  placeholder,
  searchLabel,
  legend,
  summary,
  year,
}: {
  name: string;
  filters: LoadBoardFilters;
  placeholder: string;
  searchLabel: string;
  legend: string;
  summary: BoardSummary | null;
  year: { code: string | null; closed: boolean } | null;
}) {
  return (
    <>
      <div className={styles.toolbar}>
        <label className={styles.search}>
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            className={styles.searchInput}
            value={filters.search}
            onChange={(event) => filters.setSearch(event.target.value)}
            placeholder={placeholder}
            aria-label={searchLabel}
          />
        </label>
        <fieldset className={academic.filterGroup}>
          <legend className="sr-only">{legend}</legend>
          {TEACHER_LOAD_FILTERS.map((filter) => (
            <label
              key={filter.value}
              className={academic.filterOption}
              data-active={filters.status === filter.value}
            >
              <input
                type="radio"
                className="sr-only"
                name={name}
                value={filter.value}
                checked={filters.status === filter.value}
                onChange={() => filters.setStatus(filter.value)}
              />
              <span>{filter.label}</span>
            </label>
          ))}
        </fieldset>
      </div>

      {summary && (
        <p className={styles.summary} data-tone={summary.tone} role="status">
          {summary.tone === "success" ? (
            <CircleCheck size={16} aria-hidden="true" />
          ) : (
            <CircleAlert size={16} aria-hidden="true" />
          )}
          <span>{summary.text}</span>
          {year?.code && (
            <span className={styles.summaryYear}>
              {year.code}
              {year.closed ? " · cerrado" : ""}
            </span>
          )}
        </p>
      )}
    </>
  );
}
