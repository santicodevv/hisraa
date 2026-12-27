"use client";
import Link from "next/link";
import { CalendarRange, ChevronRight, Search, UserRound } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolIcon } from "@/components/shared/school-icon";
import type { ProblemDetails } from "@/lib/api/types";
import { SchoolPagination } from "../../components/school-pagination";
import { useReportCardList } from "../hooks/use-report-card-list";
import {
  periodLabel,
  periodStatusLabel,
  periodTone,
  reportCardHref,
  schoolYearLabel,
  studentsLabel,
  type ReportCardSectionListDto,
} from "../schemas/report-card-schemas";
import styles from "./report-cards.module.css";

export function ReportCardListWorkspace({
  list,
  problem,
  canRead,
}: {
  list: ReportCardSectionListDto | null;
  problem: ProblemDetails | null;
  canRead: boolean;
}) {
  const s = useReportCardList(list?.sections ?? []);
  return (
    <div className={styles.workspace}>
      <header className={styles.head}>
        <div>
          <h1 className={styles.title}>Boletines</h1>
          <p className={styles.subtitle}>
            Elige una sección para ver e imprimir los boletines de cada período.
          </p>
        </div>
        {list?.academicYearName && (
          <span className={styles.yearPill}>
            <CalendarRange size={15} aria-hidden="true" />
            {schoolYearLabel(list.academicYearName)}
          </span>
        )}
      </header>
      {problem && <ProblemAlert problem={problem} />}
      {!list ? (
        <div className={styles.empty}>
          <EmptyState
            variant="school"
            title={canRead ? "No se pudieron cargar los boletines" : "Sin acceso a Boletines"}
            description={
              canRead
                ? "Recarga la página para volver a intentarlo."
                : "Tu equipo de administración puede revisar los accesos de tu cuenta."
            }
          />
        </div>
      ) : list.sections.length === 0 ? (
        <div className={styles.empty}>
          <EmptyState
            variant="school"
            icon={<SchoolIcon name="empty-students" />}
            title="No tienes boletines para ver"
            description="Aquí aparecen las secciones donde eres tutor. La administración del colegio las ve todas."
          />
        </div>
      ) : (
        <>
          <div className={styles.listToolbar}>
            <div className={styles.search}>
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                aria-label="Buscar sección"
                placeholder="Buscar por sección o tutor…"
                value={s.query}
                onChange={(event) => s.setQuery(event.target.value)}
              />
            </div>
            <span className="tabular-nums" role="status">
              {s.list.total} {s.list.total === 1 ? "sección" : "secciones"}
            </span>
          </div>
          {s.list.total === 0 ? (
            <div className={styles.empty}>
              <EmptyState
                variant="school"
                title="Ninguna sección coincide"
                description="Prueba con otro nombre de sección o de tutor."
              />
            </div>
          ) : (
            <ul className={styles.cards} key={s.list.page}>
              {s.list.items.map((section, index) => (
                <li
                  key={section.sectionId}
                  style={{ animationDelay: `${Math.min(index, 8) * 30}ms` }}
                >
                  <Link href={reportCardHref(section.sectionId)} className={styles.card}>
                    <div className={styles.cardHead}>
                      <h2>{section.sectionLabel}</h2>
                      <ChevronRight size={17} aria-hidden="true" />
                    </div>
                    <p className={styles.cardMeta}>
                      <UserRound size={14} aria-hidden="true" />
                      {section.isTutor
                        ? "Eres el tutor"
                        : section.tutorName
                          ? `Tutor: ${section.tutorName}`
                          : "Sin tutor asignado"}
                      <span>· {studentsLabel(section.studentCount)}</span>
                    </p>
                    <ul className={styles.cardPeriods}>
                      {section.periods.map((item) => (
                        <li
                          key={item.periodCode}
                          data-tone={periodTone(item.status)}
                          title={periodStatusLabel(item, section.studentCount)}
                        >
                          {periodLabel(item.periodCode)}
                          <span className="sr-only">
                            : {periodStatusLabel(item, section.studentCount)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {s.list.pages > 1 && (
            <SchoolPagination
              variant="school"
              page={s.list.page}
              pages={s.list.pages}
              total={s.list.total}
              onPage={s.setPage}
            />
          )}
        </>
      )}
    </div>
  );
}
