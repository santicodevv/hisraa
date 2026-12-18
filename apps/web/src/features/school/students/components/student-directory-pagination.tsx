import { ArrowLeft, ArrowRight } from "lucide-react";
import styles from "./students.module.css";

function getPageWindow(
  current: number,
  totalPages: number,
): (number | "ellipsis-left" | "ellipsis-right")[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  const items: (number | "ellipsis-left" | "ellipsis-right")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);
  if (start > 2) items.push("ellipsis-left");
  for (let p = start; p <= end; p += 1) items.push(p);
  if (end < totalPages - 1) items.push("ellipsis-right");
  items.push(totalPages);
  return items;
}

export function StudentDirectoryPagination({
  page,
  pages,
  total,
  visibleCount,
  pageSize = 10,
  singular = "estudiante",
  plural = "estudiantes",
  navLabel = "Páginas de estudiantes",
  onPage,
}: {
  page: number;
  pages: number;
  total: number;
  visibleCount: number;
  pageSize?: number;
  singular?: string;
  plural?: string;
  navLabel?: string;
  onPage: (page: number) => void;
}) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = total === 0 ? 0 : Math.min(total, start + visibleCount - 1);
  const rangeLabel =
    total === 1 ? `Mostrando 1 ${singular}` : `Mostrando ${start}–${end} de ${total} ${plural}`;

  return (
    <footer className={styles.pager}>
      <span className={styles.pagerSummary}>{rangeLabel}</span>
      {pages > 1 && (
        <nav aria-label={navLabel} className={styles.pagerNav}>
          <button
            type="button"
            className={styles.pagerArrow}
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            Anterior
          </button>
          <div className={styles.pagerNumbers}>
            {getPageWindow(page, pages).map((item) =>
              typeof item === "number" ? (
                <button
                  key={item}
                  type="button"
                  className={styles.pagerNumber}
                  aria-current={item === page ? "page" : undefined}
                  aria-label={`Página ${item}`}
                  onClick={() => onPage(item)}
                >
                  {item}
                </button>
              ) : (
                <span key={item} className={styles.pagerEllipsis} aria-hidden="true">
                  …
                </span>
              ),
            )}
          </div>
          <button
            type="button"
            className={styles.pagerArrow}
            disabled={page >= pages}
            onClick={() => onPage(page + 1)}
          >
            Siguiente
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </nav>
      )}
    </footer>
  );
}
