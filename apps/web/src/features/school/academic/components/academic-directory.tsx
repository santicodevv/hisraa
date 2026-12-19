import { AcademicYearDirectory } from "./academic-year-directory";
import { AcademicGradesDirectory } from "./academic-grades-directory";
import { AcademicSubjectsDirectory } from "./academic-subjects-directory";
import { AcademicAssignmentsDirectory } from "./academic-assignments-directory";
import type { AcademicYearDto } from "@/lib/api/types";
import type { AcademicMember } from "../schemas/academic-view";
import type { AcademicState } from "../hooks/use-academic-workspace";
import type { SectionTutorEntry } from "../hooks/use-section-tutor";
export function AcademicDirectory({
  view,
  state,
  canManage,
  onManageTutor,
  onManagePeriods,
  onPrepareNext,
  tutors,
  csrfToken,
  members,
}: {
  view: string;
  state: AcademicState;
  canManage: boolean;
  onManageTutor?: (sectionId: string) => void;
  onManagePeriods?: (year: AcademicYearDto) => void;
  onPrepareNext?: (year: AcademicYearDto) => void;
  tutors?: Record<string, SectionTutorEntry>;
  csrfToken: string;
  members: readonly AcademicMember[];
}) {
  return view === "years" ? (
    <AcademicYearDirectory
      state={state}
      canManage={canManage}
      onManagePeriods={onManagePeriods}
      onPrepareNext={onPrepareNext}
    />
  ) : view === "grades" || view === "sections" ? (
    <AcademicGradesDirectory
      state={state}
      canManage={canManage}
      onManageTutor={onManageTutor}
      tutors={tutors}
    />
  ) : view === "subjects" ? (
    <AcademicSubjectsDirectory state={state} canManage={canManage} />
  ) : (
    <AcademicAssignmentsDirectory
      state={state}
      canManage={canManage}
      csrfToken={csrfToken}
      members={members}
    />
  );
}
