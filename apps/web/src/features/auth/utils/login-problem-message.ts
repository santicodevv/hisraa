import { getProblemPresentation } from "@/lib/api/problem-presentation";
import type { ProblemDetails } from "@/lib/api/types";

export function getLoginProblemMessage(problem: ProblemDetails) {
  return problem.status === 401
    ? "El correo o la contraseña no son correctos. Revisa tus datos e inténtalo de nuevo."
    : getProblemPresentation(problem).message;
}
