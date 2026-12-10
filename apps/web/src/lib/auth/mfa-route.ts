import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { AUTH_API_TIMEOUT_MS } from "@/lib/auth/auth-timeouts";
import { toSessionUser, type IssuedTokens } from "@/lib/auth/backend-auth";
import { verifyCsrfProtection } from "@/lib/auth/csrf";
import {
  buildRateLimitProblemResponse,
  checkIpRateLimit,
  extractClientIp,
} from "@/lib/auth/rate-limit";
import { deriveRequestOrigin } from "@/lib/auth/request-origin";
import {
  buildSessionCookieOptions,
  createSession,
  getSessionCookieName,
  getValidSessionById,
  revokeAllUserSessions,
  type StoredSessionRecord,
} from "@/lib/auth/session-store";

export type AuthenticatedMfaAction =
  "status" | "setup" | "enable" | "disable" | "recovery-codes/regenerate";

function getApiBaseUrl(): string {
  return (process.env.API_BASE_URL ?? "http://localhost:5080").trim().replace(/\/$/, "");
}

function problemResponse(status: number, title: string, detail?: string): NextResponse {
  return NextResponse.json(
    { title, status, detail },
    {
      status,
      headers: { "Content-Type": "application/problem+json", "Cache-Control": "no-store" },
    },
  );
}

export async function handleAuthenticatedMfaRequest(
  request: NextRequest,
  action: AuthenticatedMfaAction,
): Promise<NextResponse> {
  const { host, proto } = deriveRequestOrigin(request);
  const session = await getValidSessionById(request.cookies.get(getSessionCookieName())?.value);
  if (!session || session.host.toLowerCase() !== host.toLowerCase()) {
    return problemResponse(401, "Sesión no activa");
  }

  const isMutation = action !== "status";
  if (isMutation) {
    const csrf = verifyCsrfProtection({
      method: request.method,
      headerToken: request.headers.get("x-csrf-token"),
      sessionToken: session.csrfToken,
      originHeader: request.headers.get("origin"),
      expectedHost: host,
    });
    if (!csrf.ok) {
      return problemResponse(403, "Verificación CSRF fallida");
    }

    const clientIp = extractClientIp(request.headers);
    const rateLimit = await checkIpRateLimit({
      bucket: "auth-mfa",
      clientIp,
      host,
      limit: 15,
      windowSeconds: 60,
    });
    if (!rateLimit.allowed) {
      return buildRateLimitProblemResponse(rateLimit);
    }
  }

  let body: string | undefined;
  if (action === "enable" || action === "disable" || action === "recovery-codes/regenerate") {
    try {
      const parsed = await request.json();
      body = JSON.stringify(parsed);
    } catch {
      return problemResponse(400, "Solicitud inválida", "El cuerpo debe ser JSON válido.");
    }
  }

  const clientIp = extractClientIp(request.headers);
  let backendResponse: Response;
  try {
    backendResponse = await fetch(`${getApiBaseUrl()}/api/auth/mfa/${action}`, {
      method: action === "status" ? "GET" : "POST",
      headers: {
        Accept: "application/json, application/problem+json",
        ...(body ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${session.tokens.accessToken}`,
        "X-Forwarded-Host": host,
        "X-Forwarded-Proto": proto,
        ...(clientIp !== "unknown" ? { "X-Forwarded-For": clientIp } : {}),
      },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(AUTH_API_TIMEOUT_MS),
    });
  } catch {
    return problemResponse(
      503,
      "Servicio no disponible",
      "No fue posible conectar con el servidor de autenticación.",
    );
  }

  if (!backendResponse.ok) {
    let payload: unknown = {
      title: "No se pudo completar la operación MFA",
      status: backendResponse.status,
    };
    try {
      payload = await backendResponse.json();
    } catch {
      // Conservar error seguro.
    }
    return NextResponse.json(payload, {
      status: backendResponse.status,
      headers: { "Content-Type": "application/problem+json", "Cache-Control": "no-store" },
    });
  }

  if (action === "disable") {
    try {
      await revokeAllUserSessions(session.user.sub);
    } catch {
      // El backend ya revocó los tokens; siempre limpiamos la cookie local.
    }
    const response = new NextResponse(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
    response.cookies.set(getSessionCookieName(), "", buildSessionCookieOptions(0));
    return response;
  }

  const data = (await backendResponse.json()) as Record<string, unknown>;

  if (action === "enable") {
    // Al activar MFA, el backend devuelve tokens nuevos con amr=["pwd","totp"].
    // Actualizamos la sesión en Redis y NUNCA devolvemos los tokens al navegador.
    const tokens = data.tokens as IssuedTokens | undefined;
    const recoveryCodes = Array.isArray(data.recoveryCodes) ? data.recoveryCodes : [];
    let newSession: StoredSessionRecord | null = null;
    if (tokens?.accessToken && tokens?.refreshToken) {
      try {
        await revokeAllUserSessions(session.user.sub);
        newSession = await createSession({
          user: toSessionUser(tokens),
          tokens: {
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            accessTokenExpiresAt: new Date(tokens.accessTokenExpiresAtUtc).getTime(),
          },
          host: host.toLowerCase(),
        });
      } catch {
        newSession = null;
      }
    }

    const response = NextResponse.json(
      {
        enabled: true,
        recoveryCodes,
        sessionRefreshed: newSession !== null,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );

    if (newSession) {
      response.cookies.set(
        getSessionCookieName(),
        newSession.sessionId,
        buildSessionCookieOptions(),
      );
    }
    return response;
  }

  return NextResponse.json(data, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
