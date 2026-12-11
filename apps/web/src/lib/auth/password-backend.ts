import "server-only";
import { getApiBaseUrl, internalApiHeaders } from "@/lib/api/internal-api";
import { AUTH_API_TIMEOUT_MS } from "@/lib/auth/auth-timeouts";
import type { PasswordAction } from "@/features/auth/schemas/password-schemas";
import type { ProblemDetails } from "@/lib/api/types";

export async function submitBackendPassword(
  action: PasswordAction,
  body: unknown,
  host: string,
  proto: string,
  accessToken?: string,
  clientIp?: string,
): Promise<{ ok: true } | { ok: false; problem: ProblemDetails }> {
  try {
    const response = await fetch(`${getApiBaseUrl()}/api/auth/password/${action}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, application/problem+json",
        ...internalApiHeaders(),
        "X-Forwarded-Host": host,
        "X-Forwarded-Proto": proto,
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...(clientIp && clientIp !== "unknown" ? { "X-Forwarded-For": clientIp } : {}),
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(AUTH_API_TIMEOUT_MS),
    });
    if (response.ok) return { ok: true };
    let problem: ProblemDetails = {
      title: "No se pudo actualizar la contraseña",
      status: response.status,
    };
    try {
      const parsed = (await response.json()) as Partial<ProblemDetails>;
      problem = {
        title: parsed.title ?? problem.title,
        status: response.status,
        detail: parsed.detail,
        errors: parsed.errors,
      };
    } catch {
      /* Se conserva el error seguro. */
    }
    return { ok: false, problem };
  } catch {
    return {
      ok: false,
      problem: {
        title: "Servicio no disponible",
        status: 503,
        detail: "Inténtelo nuevamente en unos segundos.",
      },
    };
  }
}
