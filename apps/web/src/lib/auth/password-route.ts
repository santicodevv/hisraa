import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  type PasswordAction,
} from "@/features/auth/schemas/password-schemas";
import { validateOriginMatchesHost, verifyCsrfProtection } from "@/lib/auth/csrf";
import {
  buildRateLimitProblemResponse,
  checkIpRateLimit,
  extractClientIp,
} from "@/lib/auth/rate-limit";
import { deriveRequestOrigin } from "@/lib/auth/request-origin";
import { submitBackendPassword } from "@/lib/auth/password-backend";
import {
  getSessionCookieName,
  getValidSessionById,
  revokeAllUserSessions,
  buildSessionCookieOptions,
} from "@/lib/auth/session-store";

function problem(status: number, title: string, detail?: string) {
  return NextResponse.json(
    { title, status, detail },
    {
      status,
      headers: { "Content-Type": "application/problem+json", "Cache-Control": "no-store" },
    },
  );
}

export async function handlePasswordRequest(
  request: NextRequest,
  action: PasswordAction,
): Promise<NextResponse> {
  const { host, proto } = deriveRequestOrigin(request);
  if (!validateOriginMatchesHost(request.headers.get("origin"), host).ok)
    return problem(403, "Solicitud rechazada por protección CSRF");
  const clientIp = extractClientIp(request.headers);
  const rateLimit = await checkIpRateLimit({
    bucket: `auth-password-${action}`,
    clientIp,
    host,
    limit: 10,
    windowSeconds: 60,
  });
  if (!rateLimit.allowed) return buildRateLimitProblemResponse(rateLimit);
  const session =
    action === "change"
      ? await getValidSessionById(request.cookies.get(getSessionCookieName())?.value)
      : null;
  if (action === "change") {
    if (!session || session.host.toLowerCase() !== host.toLowerCase())
      return problem(401, "Sesión no activa");
    const csrf = verifyCsrfProtection({
      method: request.method,
      headerToken: request.headers.get("x-csrf-token"),
      sessionToken: session.csrfToken,
      originHeader: request.headers.get("origin"),
      expectedHost: host,
    });
    if (!csrf.ok) return problem(403, "Verificación CSRF fallida");
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return problem(400, "Solicitud inválida", "El cuerpo debe ser JSON válido.");
  }
  const schema =
    action === "forgot"
      ? forgotPasswordSchema
      : action === "reset"
        ? resetPasswordSchema
        : changePasswordSchema;
  const parsed = schema.safeParse(body);
  if (!parsed.success) return problem(400, "Datos inválidos", parsed.error.issues[0]?.message);
  const result =
    clientIp !== "unknown"
      ? await submitBackendPassword(
          action,
          parsed.data,
          host,
          proto,
          session?.tokens.accessToken,
          clientIp,
        )
      : await submitBackendPassword(action, parsed.data, host, proto, session?.tokens.accessToken);
  if (!result.ok)
    return NextResponse.json(result.problem, {
      status: result.problem.status ?? 500,
      headers: { "Content-Type": "application/problem+json", "Cache-Control": "no-store" },
    });
  if (session) {
    try {
      await revokeAllUserSessions(session.user.sub);
    } catch {
      // El backend ya revocó las credenciales; se elimina siempre la cookie local.
    }
  }
  const response =
    action === "forgot"
      ? NextResponse.json(
          {
            message:
              "Si existe una cuenta con ese correo, recibirá un enlace para restablecer su contraseña.",
          },
          { status: 202, headers: { "Cache-Control": "no-store" } },
        )
      : new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  if (session) response.cookies.set(getSessionCookieName(), "", buildSessionCookieOptions(0));
  return response;
}
