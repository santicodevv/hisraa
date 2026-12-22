"use client";
import { useUnsavedChanges } from "@/features/platform/hooks/use-unsaved-changes";
import { useTechnicalPlan } from "./use-technical-plan";
import { useTechnicalTrackForm } from "./use-technical-track-form";
import { useTechnicalTrackList } from "./use-technical-track-list";

export function useTechnicalTracks({
  csrfToken,
  canRead,
  academicYearId = null,
}: {
  csrfToken: string;
  canRead: boolean;
  academicYearId?: string | null;
}) {
  const list = useTechnicalTrackList(canRead, academicYearId);
  const form = useTechnicalTrackForm(csrfToken, list.reload);
  const plan = useTechnicalPlan(csrfToken, list.reload);
  useUnsavedChanges(Boolean(form.target && form.form.formState.isDirty));
  return { list, form, plan };
}
export type TechnicalTracksState = ReturnType<typeof useTechnicalTracks>;
