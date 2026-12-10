import type { ProblemDetails } from "./types";

export interface ProblemPresentation {
  title: string;
  description: string;
  message: string;
  fieldErrors: string[];
  variant: "destructive" | "warning";
}

export function isMfaRequiredProblem(problem: Pick<ProblemDetails, "type" | "status">): boolean {
  return problem.status === 403 && Boolean(problem.type?.toLowerCase().endsWith("/mfa-required"));
}

export function getPublicProblemText(value: string | undefined): string | undefined {
  const text = value?.trim();
  if (!text || text.length > 1600) return undefined;
  if (
    /\b(?:exception|stack\s*trace|trace\s*id|sqlstate|Npgsql|System\.[A-Z][\w.]*|Microsoft\.[A-Z][\w.]*)\b/i.test(
      text,
    )
  )
    return undefined;
  if (
    /(?:\bat\s+[\w.]+\([^)]*\)|\b(?:password|secret|connectionstring|access_token|refresh_token)\s*[:=]|Bearer\s+[\w.-]+)/i.test(
      text,
    )
  )
    return undefined;
  if (/^[\w-]+(?:\.[\w-]+)+(?:\s*\(HTTP\s*\d+\))?$/.test(text)) return undefined;
  if (
    /^(?:Bad Request|Unauthorized|Forbidden|Not Found|Conflict|Validation Failed|Internal Server Error|Service Unavailable|Bad Gateway|Gateway Timeout|Request Failed)$/i.test(
      text,
    )
  )
    return undefined;
  return text.replace(/\s*\(HTTP\s*\d{3}\)\s*$/i, "");
}

export function getProblemPresentation(problem: ProblemDetails): ProblemPresentation {
  const mfaRequired = isMfaRequiredProblem(problem);
  const suspended =
    problem.status === 423 && /suspend/i.test(`${problem.type ?? ""} ${problem.title}`);
  const titles: Record<number, string> = {
    400: "Revisa la información",
    401: "Tu sesión ha caducado",
    403: "No tienes permiso para esta acción",
    404: "La información ya no está disponible",
    409: "No se pudo guardar el cambio",
    413: "El archivo supera el tamaño permitido",
    422: "Revisa la información",
    423: suspended ? "El colegio está suspendido" : "Acceso temporalmente bloqueado",
    429: "Espera un momento antes de volver a intentarlo",
  };
  const fallbacks: Record<number, string> = {
    400: "Comprueba los datos e inténtalo de nuevo.",
    401: "Vuelve a iniciar sesión para continuar.",
    403: "Consulta con la administración del colegio si necesitas este acceso.",
    404: "Actualiza la vista para consultar la información disponible.",
    409: "La información cambió o ya existe un registro con esos datos. Revisa la selección.",
    413: "Selecciona un archivo más pequeño e inténtalo de nuevo.",
    422: "Comprueba los datos e inténtalo de nuevo.",
    423: suspended
      ? "Contacta con la administración para revisar el acceso al colegio."
      : "Espera unos minutos e inténtalo de nuevo.",
    429: "Hay demasiadas solicitudes. Inténtalo de nuevo en unos instantes.",
  };
  const title = mfaRequired
    ? "Verifica tu identidad"
    : (titles[problem.status] ?? "No se pudo completar la operación");
  const fieldErrors =
    problem.status < 500
      ? [
          ...new Set(
            Object.values(problem.errors ?? {})
              .flat()
              .map(getPublicProblemText)
              .filter((message): message is string => Boolean(message)),
          ),
        ]
      : [];
  const description = mfaRequired
    ? "Completa la verificación en dos pasos para continuar."
    : problem.status >= 500
      ? "El servicio no está disponible en este momento. Inténtalo de nuevo más tarde."
      : (getPublicProblemText(problem.detail) ??
        fieldErrors[0] ??
        getPublicProblemText(problem.title) ??
        fallbacks[problem.status] ??
        "Inténtalo de nuevo. Si el problema continúa, contacta con la administración.");
  return {
    title,
    description,
    message:
      (problem.status === 400 || problem.status === 422) && fieldErrors.length > 0
        ? fieldErrors.join("\n")
        : description,
    fieldErrors,
    variant: mfaRequired || problem.status === 423 ? "warning" : "destructive",
  };
}
