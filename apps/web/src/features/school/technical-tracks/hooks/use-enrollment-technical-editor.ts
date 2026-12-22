"use client";
import { useState } from "react";
import { NO_TECHNICAL_TRACK, toTrackId } from "../schemas/technical-enrollment-schemas";
import { useTechnicalAssignment } from "./use-technical-assignment";
import { useTechnicalAvailability } from "./use-technical-availability";

/** Edición en línea de la técnica de una matrícula: abrir, elegir, guardar o quitar (0% JSX). */
export function useEnrollmentTechnicalEditor({
  enrollmentId,
  academicYearId,
  gradeLevelId,
  currentTrackId,
  csrfToken,
  onChanged,
}: {
  enrollmentId: string;
  academicYearId: string;
  gradeLevelId: string | null | undefined;
  currentTrackId: string | null;
  csrfToken: string;
  onChanged: () => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(currentTrackId ?? NO_TECHNICAL_TRACK);
  const availability = useTechnicalAvailability({
    enabled: open,
    academicYearId,
    gradeLevelId,
  });
  const assignment = useTechnicalAssignment({
    csrfToken,
    onChanged: async () => {
      await onChanged();
      setOpen(false);
    },
  });

  function show() {
    setDraft(currentTrackId ?? NO_TECHNICAL_TRACK);
    setOpen(true);
  }
  function close() {
    if (!assignment.pending) setOpen(false);
  }
  function save() {
    assignment.assign(enrollmentId, toTrackId(draft));
  }
  function remove() {
    assignment.assign(enrollmentId, null);
  }

  return {
    open,
    show,
    close,
    draft,
    setDraft,
    availability,
    pending: assignment.pending,
    canSave: availability.status === "ready" && draft !== (currentTrackId ?? NO_TECHNICAL_TRACK),
    save,
    remove,
  };
}
export type EnrollmentTechnicalEditorState = ReturnType<typeof useEnrollmentTechnicalEditor>;
