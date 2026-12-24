"use client";

import { useState } from "react";
import { assignTeacher, fetchTeacherLoadBoard, updateGradePlan } from "../api/academic-api";
import {
  planSubjectIds,
  resolveSelectedSection,
  samePlan,
  sectionTitle,
  togglePlanSubject,
  type TeacherLoadBoardDto,
  type TeacherLoadSectionDto,
  type TeacherLoadSlotDto,
} from "../schemas/teacher-load";
import { useLoadBoard } from "./use-load-board";

type Options = {
  csrfToken: string;
  academicYearId?: string;
  refreshKey: unknown;
  onAssignmentsChanged: () => Promise<void> | void;
};

/** Vista «Por curso»: el tablero de carga más el plan de materias de cada grado. */
export function useTeacherLoadBoard({ csrfToken, ...options }: Options) {
  const base = useLoadBoard<TeacherLoadSectionDto, TeacherLoadBoardDto>({
    fetchBoard: fetchTeacherLoadBoard,
    ...options,
  });
  const [plan, setPlan] = useState<{ section: TeacherLoadSectionDto; draft: string[] } | null>(
    null,
  );
  const [planBusy, setPlanBusy] = useState(false);

  async function savePlan() {
    if (!plan || planBusy) return;
    setPlanBusy(true);
    base.setFeedback(null);
    const result = await updateGradePlan(plan.section.gradeLevelId, plan.draft, csrfToken);
    setPlanBusy(false);
    if (!result.ok) {
      base.setFeedback({
        tone: "error",
        title: "No se pudo guardar el plan",
        detail: result.problem.detail ?? undefined,
        status: result.status,
      });
      return;
    }
    base.setFeedback({
      tone: "success",
      title: `Plan de ${plan.section.gradeLevelName} actualizado`,
    });
    setPlan(null);
    base.reload();
  }

  return {
    ...base,
    selected: resolveSelectedSection(base.items, base.selectedId),
    assignTeacher: (section: TeacherLoadSectionDto, slot: TeacherLoadSlotDto, teacherId: string) =>
      base.assign({ id: section.sectionId, title: sectionTitle(section) }, slot, () =>
        assignTeacher(
          {
            sectionId: section.sectionId,
            subjectId: slot.subjectId,
            teacherMembershipId: teacherId,
          },
          csrfToken,
        ),
      ),
    plan,
    planBusy,
    planDirty: Boolean(plan && !samePlan(plan.draft, planSubjectIds(plan.section))),
    openPlan: (section: TeacherLoadSectionDto) =>
      setPlan({ section, draft: planSubjectIds(section) }),
    togglePlanSubject: (subjectId: string) =>
      setPlan((current) =>
        current ? { ...current, draft: togglePlanSubject(current.draft, subjectId) } : current,
      ),
    closePlan: () => {
      if (!planBusy) setPlan(null);
    },
    savePlan,
  };
}

export type TeacherLoadBoardState = ReturnType<typeof useTeacherLoadBoard>;
