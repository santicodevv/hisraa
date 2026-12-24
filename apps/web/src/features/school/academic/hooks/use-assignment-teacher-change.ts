"use client";

import { useState, useTransition } from "react";
import { changeAssignmentTeacher } from "../api/academic-api";

export interface AssignmentTeacherChangeTarget {
  id: string;
  label: string;
  currentTeacherMembershipId: string;
  currentTeacherName: string;
}

interface Params {
  csrfToken: string;
  onChanged: (message: string) => Promise<void> | void;
}

/** Cambiar el docente de una asignación conservando su asistencia y sus notas. */
export function useAssignmentTeacherChange({ csrfToken, onChanged }: Params) {
  const [target, setTarget] = useState<AssignmentTeacherChangeTarget | null>(null);
  const [teacherId, setTeacherId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();

  const request = (next: AssignmentTeacherChangeTarget) => {
    setError(null);
    setTeacherId("");
    setTarget(next);
  };
  const cancel = () => {
    if (isSaving) return;
    setTarget(null);
    setError(null);
  };
  const confirm = () => {
    if (!target || isSaving) return;
    if (!teacherId) {
      setError("Selecciona el nuevo docente.");
      return;
    }
    const current = target;
    startTransition(async () => {
      const result = await changeAssignmentTeacher(current.id, teacherId, csrfToken);
      if (!result.ok) {
        setError(result.problem.detail ?? "No se pudo cambiar el docente. Intenta nuevamente.");
        return;
      }
      setTarget(null);
      await onChanged(`Docente cambiado: ${current.label}`);
    });
  };

  return { target, teacherId, setTeacherId, error, isSaving, request, cancel, confirm };
}

export type AssignmentTeacherChangeState = ReturnType<typeof useAssignmentTeacherChange>;
