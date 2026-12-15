import type { ProblemDetails } from "@/lib/api/types";

export type AcademicDeletionKind = "year" | "grade" | "section" | "subject" | "assignment";

export interface AcademicDeletionTarget {
  kind: AcademicDeletionKind;
  id: string;
  label: string;
}

const nouns: Record<AcademicDeletionKind, string> = {
  year: "año escolar",
  grade: "grado",
  section: "sección",
  subject: "materia",
  assignment: "asignación",
};

export function academicDeletionCopy(target: AcademicDeletionTarget) {
  const noun = nouns[target.kind];
  if (target.kind === "assignment")
    return {
      title: `Retirar ${target.label}`,
      description:
        "El docente dejará de tener esta materia en ese curso. Solo se puede retirar si aún no tiene asistencia ni calificaciones registradas.",
      success: `Materia retirada: ${target.label}`,
      confirm: "Retirar",
      pending: "Retirando…",
    };
  return {
    confirm: "Eliminar",
    pending: "Eliminando…",
    title: `Eliminar ${noun} ${target.label}`,
    description:
      target.kind === "year"
        ? "Solo se puede eliminar un año escolar sin secciones, periodos, matrículas ni asignaciones docentes. Esta acción no se puede deshacer."
        : target.kind === "grade"
          ? "Solo se puede eliminar un grado sin secciones. Esta acción no se puede deshacer."
          : target.kind === "subject"
            ? "Solo se puede eliminar una materia sin asignaciones en Carga docente ni calificaciones. Esta acción no se puede deshacer."
            : "Solo se puede eliminar una sección sin matrículas, asignaciones docentes, asistencia ni calificaciones. Esta acción no se puede deshacer.",
    success: `${noun.charAt(0).toUpperCase()}${noun.slice(1)} ${target.label} ${target.kind === "section" || target.kind === "subject" ? "eliminada" : "eliminado"}`,
  };
}

/** Convierte el ProblemDetails del API en un mensaje legible para el diálogo. */
export function describeAcademicDeletionProblem(
  status: number,
  problem: Pick<ProblemDetails, "title" | "detail">,
): string {
  if (status === 409 && problem.detail) return problem.detail;
  if (status === 404) return "El elemento ya no existe. Actualiza la lista.";
  if (status === 403) return "No tienes permiso para eliminar estructura académica.";
  return problem.detail ?? "No se pudo eliminar. Intenta nuevamente.";
}
