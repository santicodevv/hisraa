import type { AcademicMember } from "../schemas/academic-view";
import { AcademicYearFilter } from "./academic-filters";
import { TeacherLoadBoard } from "./teacher-load-board";
import { TeacherLoadTeachers } from "./teacher-load-teachers";
import type { AcademicState } from "../hooks/use-academic-workspace";
import { useAcademicAssignmentDirectory } from "../hooks/use-academic-assignment-directory";
import styles from "./teacher-load.module.css";

const TABS = [
  { value: "section", label: "Por curso" },
  { value: "teacher", label: "Por docente" },
] as const;

export function AcademicAssignmentsDirectory({
  state: s,
  canManage,
  csrfToken,
  members,
}: {
  state: AcademicState;
  canManage: boolean;
  csrfToken: string;
  members: readonly AcademicMember[];
}) {
  const list = useAcademicAssignmentDirectory(s);
  const active = s.assignmentView === "teacher" ? "teacher" : "section";
  return (
    <>
      <div className={styles.tabsRow}>
        <nav className={styles.tabs} aria-label="Ver carga docente" role="tablist">
          {TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={active === tab.value}
              className={styles.tab}
              onClick={() => list.setView(tab.value)}
            >
              {tab.label}
            </button>
          ))}
        </nav>
        <div className={styles.tabsSide}>
          <AcademicYearFilter state={{ ...s, setSelectedAcademicYearId: list.setAcademicYear }} />
        </div>
      </div>
      <div key={active} className="animate-fade-in-up min-w-0">
        {active === "section" ? (
          <TeacherLoadBoard
            state={s}
            canManage={canManage}
            csrfToken={csrfToken}
            members={members}
          />
        ) : (
          <TeacherLoadTeachers
            state={s}
            list={list}
            canManage={canManage}
            onGoToCourses={() => list.setView("section")}
          />
        )}
      </div>
    </>
  );
}
