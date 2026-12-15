import { Button } from "@/components/ui/button";
import { pageWindow, promotionRangeLabel } from "../schemas/course-promotion-schemas";
import styles from "./courses.module.css";

export function CoursePromotionPagination({
  page,
  onPage,
}: {
  page: { page: number; pages: number; total: number; start: number; items: unknown[] };
  onPage: (page: number) => void;
}) {
  return (
    <footer className={styles.pPager}>
      <span>{promotionRangeLabel(page)}</span>
      {page.pages > 1 && (
        <nav aria-label="Páginas de estudiantes" className={styles.pPagerNav}>
          <Button
            variant="ghost"
            size="sm"
            disabled={page.page <= 1}
            onClick={() => onPage(page.page - 1)}
          >
            ← Anterior
          </Button>
          {pageWindow(page.page, page.pages).map((item) =>
            typeof item === "number" ? (
              <button
                key={item}
                type="button"
                className={styles.pPageNumber}
                aria-current={item === page.page ? "page" : undefined}
                aria-label={`Página ${item}`}
                onClick={() => onPage(item)}
              >
                {item}
              </button>
            ) : (
              <span key={item} aria-hidden="true">
                …
              </span>
            ),
          )}
          <Button
            variant="ghost"
            size="sm"
            disabled={page.page >= page.pages}
            onClick={() => onPage(page.page + 1)}
          >
            Siguiente →
          </Button>
        </nav>
      )}
    </footer>
  );
}
