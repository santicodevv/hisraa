import { ArrowLeft, ArrowRight } from "lucide-react";
import styles from "./grading-notebook.module.css";

type PageItem = number | "gap-start" | "gap-end";

function pageNumbers(page: number, pages: number): PageItem[] {
  if (pages <= 5) return Array.from({ length: pages }, (_, i) => i + 1);
  const items: PageItem[] = [1];
  const from = Math.max(2, page - 1);
  const to = Math.min(pages - 1, page + 1);
  if (from > 2) items.push("gap-start");
  for (let n = from; n <= to; n += 1) items.push(n);
  if (to < pages - 1) items.push("gap-end");
  items.push(pages);
  return items;
}

export function GradingPagination({
  page,
  onPage,
}: {
  page: { page: number; pages: number; total: number; rows: readonly unknown[] };
  onPage: (page: number) => void;
}) {
  if (page.total === 0) return null;
  const from = (page.page - 1) * 10 + 1;
  const to = from + page.rows.length - 1;
  return (
    <footer className={styles.pager}>
      <span className="tabular-nums">
        {from}–{to} de {page.total} estudiantes
      </span>
      {page.pages > 1 && (
        <nav aria-label="Páginas de estudiantes" className={styles.pagerNav}>
          <span className="sr-only">
            Página {page.page} de {page.pages}
          </span>
          <button
            type="button"
            className={styles.pagerStep}
            aria-label="Página anterior"
            disabled={page.page <= 1}
            onClick={() => onPage(page.page - 1)}
          >
            <ArrowLeft size={14} aria-hidden="true" />
          </button>
          {pageNumbers(page.page, page.pages).map((item) =>
            typeof item === "number" ? (
              <button
                key={item}
                type="button"
                className={styles.pageNumber}
                aria-current={item === page.page ? "page" : undefined}
                aria-label={`Página ${item}`}
                onClick={() => onPage(item)}
              >
                {item}
              </button>
            ) : (
              <span key={item} className={styles.pageGap} aria-hidden="true">
                …
              </span>
            ),
          )}
          <button
            type="button"
            className={styles.pagerStep}
            aria-label="Página siguiente"
            disabled={page.page >= page.pages}
            onClick={() => onPage(page.page + 1)}
          >
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </nav>
      )}
    </footer>
  );
}
