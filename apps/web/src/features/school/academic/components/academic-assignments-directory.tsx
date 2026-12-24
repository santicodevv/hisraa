import { useMemo } from "react";
import { useTechnicalHidden } from "../../modules/technical-module-context";
import { selectAcademicTeachers, type AcademicMember } from "../schemas/academic-view";
import { AcademicYearFilter } from "./academic-filters";
import { TeacherLoadBoard } from "./teacher-load-board";
import { TeacherLoadTeachers } from "./teacher-load-teachers";
import { TechnicalLoadBoard } from "./technical-load-board";
import type { AcademicState } from "../hooks/use-academic-workspace";
import { useAcademicAssignmentDirectory } from "../hooks/use-academic-assignment-directory";
import styles from "./teacher-load.module.css";

const TABS = [
  { value: "section", label: "Por curso" },
  { value: "technical", label: "Técnicas" },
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
  const technicalHidden = useTechnicalHidden();
  const tabs = TABS.filter((tab) => tab.value !== "technical" || !technicalHidden);
  const active = tabs.find((tab) => tab.value === s.assignmentView)?.value ?? "section";
  const teachers = useMemo(
    () =>
      selectAcademicTeachers([...members]).map((member) => ({
        value: member.membershipId,
        label: member.displayName,
      })),
    [members],
  );
  return (
    <>
      <div className={styles.tabsRow}>
        <nav className={styles.tabs} aria-label="Ver carga docente" role="tablist">
          {tabs.map((tab) => (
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
            teachers={teachers}
          />
        ) : active === "technical" ? (
          <TechnicalLoadBoard
            state={s}
            canManage={canManage}
            csrfToken={csrfToken}
            teachers={teachers}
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
