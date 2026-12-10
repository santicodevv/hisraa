import type { ProblemDetails } from "@/lib/api/types";
import type {
  MfaEnableResponse,
  MfaRecoveryCodesResponse,
  MfaSetupData,
  MfaStatus,
} from "../schemas/mfa-schemas";

export type MfaApiResult<T> = { ok: true; data: T } | { ok: false; problem: ProblemDetails };

async function parseProblem(response: Response, fallbackTitle: string): Promise<ProblemDetails> {
  let problem: ProblemDetails = { title: fallbackTitle, status: response.status };
  try {
    const parsed = (await response.json()) as Partial<ProblemDetails>;
    problem = {
      type: parsed.type,
      title: parsed.title ?? fallbackTitle,
      status: parsed.status ?? response.status,
      detail: parsed.detail,
      errors: parsed.errors,
    };
  } catch {
    // Conservar error por defecto.
  }
  return problem;
}

export async function fetchMfaStatus(): Promise<MfaApiResult<MfaStatus>> {
  try {
    const response = await fetch("/api/auth/mfa/status", {
      method: "GET",
      headers: { Accept: "application/json, application/problem+json" },
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!response.ok) {
      return {
        ok: false,
        problem: await parseProblem(response, "No se pudo consultar el estado MFA"),
      };
    }
    return { ok: true, data: (await response.json()) as MfaStatus };
  } catch {
    return {
      ok: false,
      problem: { title: "Error de conexión", status: 503, detail: "Inténtalo nuevamente." },
    };
  }
}

export async function beginMfaSetup(csrfToken: string): Promise<MfaApiResult<MfaSetupData>> {
  try {
    const response = await fetch("/api/auth/mfa/setup", {
      method: "POST",
      headers: {
        Accept: "application/json, application/problem+json",
        "X-CSRF-Token": csrfToken,
      },
      credentials: "same-origin",
    });
    if (!response.ok) {
      return {
        ok: false,
        problem: await parseProblem(response, "No se pudo iniciar la configuración MFA"),
      };
    }
    return { ok: true, data: (await response.json()) as MfaSetupData };
  } catch {
    return {
      ok: false,
      problem: { title: "Error de conexión", status: 503, detail: "Inténtalo nuevamente." },
    };
  }
}

export async function enableMfa(
  csrfToken: string,
  code: string,
): Promise<MfaApiResult<MfaEnableResponse>> {
  try {
    const response = await fetch("/api/auth/mfa/enable", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, application/problem+json",
        "X-CSRF-Token": csrfToken,
      },
      body: JSON.stringify({ code }),
      credentials: "same-origin",
    });
    if (!response.ok) {
      return { ok: false, problem: await parseProblem(response, "No se pudo activar MFA") };
    }
    return { ok: true, data: (await response.json()) as MfaEnableResponse };
  } catch {
    return {
      ok: false,
      problem: { title: "Error de conexión", status: 503, detail: "Inténtalo nuevamente." },
    };
  }
}

export async function regenerateMfaRecoveryCodes(
  csrfToken: string,
  currentPassword: string,
  code: string,
): Promise<MfaApiResult<MfaRecoveryCodesResponse>> {
  try {
    const response = await fetch("/api/auth/mfa/recovery-codes/regenerate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, application/problem+json",
        "X-CSRF-Token": csrfToken,
      },
      body: JSON.stringify({ currentPassword, code }),
      credentials: "same-origin",
    });
    if (!response.ok) {
      return {
        ok: false,
        problem: await parseProblem(response, "No se pudieron regenerar los códigos"),
      };
    }
    return { ok: true, data: (await response.json()) as MfaRecoveryCodesResponse };
  } catch {
    return {
      ok: false,
      problem: { title: "Error de conexión", status: 503, detail: "Inténtalo nuevamente." },
    };
  }
}

export async function disableMfa(
  csrfToken: string,
  currentPassword: string,
  code: string,
): Promise<MfaApiResult<null>> {
  try {
    const response = await fetch("/api/auth/mfa/disable", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, application/problem+json",
        "X-CSRF-Token": csrfToken,
      },
      body: JSON.stringify({ currentPassword, code }),
      credentials: "same-origin",
    });
    if (!response.ok) {
      return { ok: false, problem: await parseProblem(response, "No se pudo desactivar MFA") };
    }
    return { ok: true, data: null };
  } catch {
    return {
      ok: false,
      problem: { title: "Error de conexión", status: 503, detail: "Inténtalo nuevamente." },
    };
  }
}
