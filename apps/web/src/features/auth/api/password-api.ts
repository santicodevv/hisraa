import type { PasswordAction } from "../schemas/password-schemas";
import type { ProblemDetails } from "@/lib/api/types";

export async function submitPassword(
  action: PasswordAction,
  payload: unknown,
  csrfToken?: string,
): Promise<ProblemDetails | null> {
  try {
    const response = await fetch(`/api/auth/password/${action}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, application/problem+json",
        ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
      },
      body: JSON.stringify(payload),
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    if (response.ok) return null;
    try {
      return (await response.json()) as ProblemDetails;
    } catch {
      return { title: "No se pudo completar la solicitud", status: response.status };
    }
  } catch {
    return {
      title: "No fue posible conectar",
      detail: "Inténtelo nuevamente en unos segundos.",
      status: 503,
    };
  }
}
