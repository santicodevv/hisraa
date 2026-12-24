"use client";
import { useMemo } from "react";
import Link from "next/link";
import { ArrowLeft, Lock, Search } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolIcon } from "@/components/shared/school-icon";
import { DatePicker } from "@/components/ui/date-picker";
import type { ProblemDetails } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { AttendancePanel } from "../../attendance/components/attendance-panel";
import { placementStudentsLabel } from "../../enrollments/schemas/placement-schemas";
import { GradingPanel } from "../../grading/components/grading-panel";
import { useCourseDetail } from "../hooks/use-course-detail";
import {
  COURSES_HREF,
  type CourseAttendanceAccess,
  type CourseGradingAccess,
} from "../schemas/course-schemas";
import {
  technicalAttendanceCourse,
  technicalClassRoster,
  technicalClassTitle,
  technicalSectionsLabel,
  type TechnicalClassDetailDto,
} from "../schemas/technical-class";
import { CoursePromotionPagination } from "./course-promotion-pagination";
import styles from "./courses.module.css";

export interface TechnicalClassWorkspaceProps {
  detail: TechnicalClassDetailDto | null;
  problem: ProblemDetails | null;
  csrfToken: string;
  attendance: CourseAttendanceAccess;
  grading: CourseGradingAccess;
}

/** Clase técnica del docente: una sola lista con estudiantes de varias secciones. */
export function TechnicalClassWorkspace({
  detail,
  problem,
  csrfToken,
  attendance,
  grading,
}: TechnicalClassWorkspaceProps) {
  const roster = useMemo(() => (detail ? technicalClassRoster(detail) : null), [detail]);
  const s = useCourseDetail(roster, attendance.canRead, grading.canRead, false, attendance.today);
  const back = (
    <Link href={COURSES_HREF} className={styles.backLink}>
      <ArrowLeft size={14} aria-hidden="true" />
      Volver a Cursos
    </Link>
  );
  if (!detail)
    return (
      <div className={styles.workspace}>
        {back}
        {problem && <ProblemAlert problem={problem} />}
        <div className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up"
            title="No encontramos esta clase"
            description="Puede que no exista o que no tengas acceso a ella."
          />
        </div>
      </div>
    );
  const item = detail.class;
  // Una clase técnica es una sola materia: no tiene pestaña Materias.
  const tabs = s.tabs.filter((tab) => tab.value !== "subjects");
  const current = s.tab === "subjects" ? "students" : s.tab;
  const subtitle = [
    technicalClassTitle(item),
    `Año escolar ${item.academicYearCode}`,
    placementStudentsLabel(item.studentCount),
    technicalSectionsLabel(item.sectionCodes),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className={styles.workspace}>
      <header className={styles.detailHeader}>
        <div className={styles.detailHeaderMain}>
          {back}
          <div className={styles.detailTitleRow}>
            <h1 className={styles.detailTitle}>{item.subjectName}</h1>
            {item.isClosed && (
              <span className={styles.closedPill}>
                <Lock size={11} aria-hidden="true" />
                Año cerrado
              </span>
            )}
          </div>
          <p className={styles.detailSubtitle}>{subtitle}</p>
        </div>
        {current === "attendance" && (
          <div className={styles.headControls}>
            <div className={styles.headDate}>
              <DatePicker
                aria-label="Fecha de asistencia"
                value={s.attendanceDate}
                max={attendance.today}
                allowClear={false}
                onValueChange={s.changeAttendanceDate}
              />
            </div>
          </div>
        )}
      </header>

      <nav aria-label="Secciones de la clase" className={styles.detailTabs} role="tablist">
        {tabs.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={current === value}
            data-active={current === value}
            className={styles.detailTab}
            onClick={() => s.changeTab(value)}
          >
            {label}
          </button>
        ))}
      </nav>

      <div key={current} className="animate-fade-in-up min-w-0">
        {current === "attendance" ? (
          <AttendancePanel
            key={s.attendanceDate}
            data={{
              course: technicalAttendanceCourse(item),
              attendanceDate: s.attendanceDate,
              today: attendance.today,
              overview: null,
              canRead: attendance.canRead,
              canRecord: attendance.canRecord,
              csrfToken,
            }}
            showDatePicker={false}
            onDirtyChange={s.setUnsaved}
          />
        ) : current === "grading" ? (
          <GradingPanel
            data={{
              assignmentId: item.teacherAssignmentId,
              workspace: grading.initial?.workspace ?? null,
              initialProblem: grading.initial?.problem ?? null,
              canRead: grading.canRead,
              csrfToken,
            }}
            onDirtyChange={s.setUnsaved}
          />
        ) : (
          <section className={styles.panel} aria-label="Estudiantes de la clase">
            <div className={styles.panelHead}>
              <div className={styles.pSearch}>
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  className={styles.pSearchInput}
                  aria-label="Buscar estudiante"
                  placeholder="Buscar por nombre o código…"
                  value={s.query}
                  onChange={(event) => s.setQuery(event.target.value)}
                />
              </div>
              <span className={cn(styles.panelCount, "tabular-nums")}>
                {placementStudentsLabel(detail.students.length)}
              </span>
            </div>
            {s.students.length === 0 ? (
              <EmptyState
                variant="school"
                className="animate-fade-in-up"
                icon={<SchoolIcon name="empty-students" />}
                title={
                  detail.students.length === 0
                    ? "Esta clase aún no tiene estudiantes"
                    : "Ningún estudiante coincide"
                }
                description={
                  detail.students.length === 0
                    ? "Aparecerán aquí cuando se matriculen en esta técnica."
                    : "Prueba con otro nombre o código."
                }
              />
            ) : (
              <>
                <ul className={styles.list} key={s.roster.page}>
                  {s.roster.items.map((student, index) => (
                    <li
                      key={student.enrollmentId}
                      className={styles.row}
                      style={{ animationDelay: `${Math.min(index, 10) * 20}ms` }}
                    >
                      <div className={styles.rowMain}>
                        <span className={styles.rowName}>{student.studentFullName}</span>
                        <span className={cn(styles.rowCode, "tabular-nums")}>
                          {student.studentCode}
                        </span>
                      </div>
                      <span className={cn(styles.courseBadge, styles.courseBadgeOutline)}>
                        Sección {student.sectionCode}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className={styles.panelPager}>
                  <CoursePromotionPagination page={s.roster} onPage={s.setPage} />
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
