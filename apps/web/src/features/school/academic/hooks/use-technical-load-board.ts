"use client";

import { assignTechnicalTeacher, fetchTechnicalLoadBoard } from "../api/academic-api";
import {
  technicalGroupKey,
  technicalGroupTitle,
  type TeacherLoadSlotDto,
  type TechnicalLoadBoardDto,
  type TechnicalLoadGroupDto,
} from "../schemas/teacher-load";
import { useLoadBoard } from "./use-load-board";

type Options = {
  csrfToken: string;
  academicYearId?: string;
  refreshKey: unknown;
  onAssignmentsChanged: () => Promise<void> | void;
};

/** Vista «Técnicas»: cada clase es una técnica en un grado, con sus módulos. */
export function useTechnicalLoadBoard({ csrfToken, ...options }: Options) {
  const base = useLoadBoard<TechnicalLoadGroupDto, TechnicalLoadBoardDto>({
    fetchBoard: fetchTechnicalLoadBoard,
    ...options,
  });
  const yearId = base.board?.academicYearId ?? null;
  return {
    ...base,
    selected:
      base.items.find((item) => technicalGroupKey(item) === base.selectedId) ??
      base.items[0] ??
      null,
    assignTeacher: async (
      group: TechnicalLoadGroupDto,
      slot: TeacherLoadSlotDto,
      teacherId: string,
    ) => {
      if (!yearId) return;
      await base.assign(
        { id: technicalGroupKey(group), title: technicalGroupTitle(group) },
        slot,
        () =>
          assignTechnicalTeacher(
            {
              academicYearId: yearId,
              gradeLevelId: group.gradeLevelId,
              technicalTrackId: group.technicalTrackId,
              subjectId: slot.subjectId,
              teacherMembershipId: teacherId,
            },
            csrfToken,
          ),
      );
    },
  };
}
