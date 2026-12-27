"use client";
import { useState } from "react";
import type { TechnicalClassDetailDto } from "../schemas/technical-class";
import type { CourseGradingMode } from "./use-course-grading";

/** Períodos o recuperación de una clase técnica. Las recuperaciones se consultan por sección. */
export function useTechnicalGrading(
  detail: TechnicalClassDetailDto,
  confirmDiscard: () => boolean,
) {
  const [mode, setMode] = useState<CourseGradingMode>("periods");
  const [sectionId, setSectionId] = useState(detail.sections[0]?.sectionId ?? null);
  return {
    mode,
    sectionId,
    changeMode: (next: CourseGradingMode) => {
      if (next !== mode && confirmDiscard()) setMode(next);
    },
    changeSection: (next: string) => {
      if (next !== sectionId && confirmDiscard()) setSectionId(next);
    },
  };
}
