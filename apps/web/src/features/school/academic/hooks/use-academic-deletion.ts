"use client";

import { useState, useTransition } from "react";
import { deleteAcademicItem } from "../api/academic-api";
import {
  academicDeletionCopy,
  describeAcademicDeletionProblem,
  type AcademicDeletionTarget,
} from "../schemas/academic-deletion";

interface UseAcademicDeletionParams {
  csrfToken: string;
  onDeleted: (message: string) => Promise<void> | void;
}

export function useAcademicDeletion({ csrfToken, onDeleted }: UseAcademicDeletionParams) {
  const [target, setTarget] = useState<AcademicDeletionTarget | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, startTransition] = useTransition();

  const request = (next: AcademicDeletionTarget) => {
    setError(null);
    setTarget(next);
  };
  const cancel = () => {
    if (isDeleting) return;
    setTarget(null);
    setError(null);
  };
  const confirm = () => {
    if (!target || isDeleting) return;
    const current = target;
    startTransition(async () => {
      const result = await deleteAcademicItem(current.kind, current.id, csrfToken);
      if (!result.ok) {
        setError(describeAcademicDeletionProblem(result.status, result.problem));
        return;
      }
      setTarget(null);
      setError(null);
      await onDeleted(academicDeletionCopy(current).success);
    });
  };

  return { target, error, isDeleting, request, cancel, confirm };
}

export type AcademicDeletionState = ReturnType<typeof useAcademicDeletion>;
