import { ArrowLeft, ArrowRight } from "lucide-react";
import { REINSCRIPTION_PAGE_SIZE } from "../schemas/reinscription-schemas";
import styles from "./reinscriptions.module.css";

type PageEntry = number | "ellipsis-left" | "ellipsis-right";

function getPageWindow(current: number, totalPages: number): PageEntry[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
  const items: PageEntry[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);
  if (start > 2) items.push("ellipsis-left");
  for (let page = start; page <= end; page += 1) items.push(page);
  if (end < totalPages - 1) items.push("ellipsis-right");
  items.push(totalPages);
  return items;
}

export function ReinscriptionPager({
  page,
  pages,
  total,
  shown,
  label,
  onPage,
}: {
  page: number;
  pages: number;
  total: number;
  shown: number;
  label: string;
  onPage: (page: number) => void;
}) {
  if (!total) return null;
  const start = (page - 1) * REINSCRIPTION_PAGE_SIZE + 1;
  const end = Math.min(total, start + shown - 1);
  return (
    <footer className={styles.pager}>
      <span className={styles.pagerSummary}>
        Mostrando {start}–{end} de {total} estudiantes
      </span>
      {pages > 1 && (
        <nav aria-label={label} className={styles.pagerNav}>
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
            {getPageWindow(page, pages).map((entry) =>
              typeof entry === "number" ? (
                <button
                  key={entry}
                  type="button"
                  className={styles.pagerNumber}
                  aria-current={entry === page ? "page" : undefined}
                  aria-label={`Página ${entry}`}
                  onClick={() => onPage(entry)}
                >
                  {entry}
                </button>
              ) : (
                <span key={entry} className={styles.pagerEllipsis} aria-hidden="true">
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
