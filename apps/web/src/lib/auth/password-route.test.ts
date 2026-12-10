import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/redis", () => ({
  getRedisClient: () => {
    throw new Error("Redis no disponible en esta prueba unitaria");
  },
}));
const mocks = vi.hoisted(() => ({ backend: vi.fn(), session: vi.fn(), revoke: vi.fn() }));
vi.mock("@/lib/auth/password-backend", () => ({ submitBackendPassword: mocks.backend }));
vi.mock("@/lib/auth/session-store", () => ({
  getSessionCookieName: () => "knorooms_session",
  getValidSessionById: mocks.session,
  revokeAllUserSessions: mocks.revoke,
  buildSessionCookieOptions: (maxAge: number) => ({
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge,
  }),
}));
import { resetMemoryRateLimiterForTests } from "@/lib/auth/rate-limit";
import { handlePasswordRequest } from "./password-route";
import type { PasswordAction } from "@/features/auth/schemas/password-schemas";

const token = `${"a".repeat(32)}.${"b".repeat(64)}`;
function request(action: PasswordAction, body: unknown, extra: Record<string, string> = {}) {
  return new NextRequest(`http://colegio-a.localhost:3000/api/auth/password/${action}`, {
    method: "POST",
    headers: {
      host: "colegio-a.localhost:3000",
      origin: "http://colegio-a.localhost:3000",
      "Content-Type": "application/json",
      cookie: "knorooms_session=private-session",
      ...extra,
    },
    body: JSON.stringify(body),
  });
}
beforeEach(() => {
  vi.clearAllMocks();
  resetMemoryRateLimiterForTests();
  mocks.backend.mockResolvedValue({ ok: true });
  mocks.revoke.mockResolvedValue(3);
  mocks.session.mockResolvedValue({
    host: "colegio-a.localhost:3000",
    csrfToken: "csrf-test",
    user: { sub: "user-test" },
    tokens: { accessToken: "private-access" },
  });
});
describe("Recuperación y cambio en BFF", () => {
  it.each(["forgot", "reset", "change"] as const)(
    "rechaza origen ajeno antes de usar credenciales en %s",
    async (action) => {
      const response = await handlePasswordRequest(
        request(action, {}, { origin: "http://otro.localhost:3000" }),
        action,
      );
      expect(response.status).toBe(403);
      expect(mocks.backend).not.toHaveBeenCalled();
      expect(mocks.session).not.toHaveBeenCalled();
    },
  );
  it("responde de forma genérica sin consultar sesión ni exponer secretos", async () => {
    const response = await handlePasswordRequest(
      request("forgot", { email: "teacher@example.invalid", tenantId: "untrusted" }),
      "forgot",
    );
    expect(response.status).toBe(202);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(mocks.backend).toHaveBeenCalledWith(
      "forgot",
      { email: "teacher@example.invalid" },
      "colegio-a.localhost:3000",
      "http",
      undefined,
    );
    expect(mocks.session).not.toHaveBeenCalled();
    expect(await response.text()).not.toContain("private");
  });
  it("no envía un token de enlace inválido al backend", async () => {
    const response = await handlePasswordRequest(
      request("reset", { token: "invalid", newPassword: "NewPassword123!" }),
      "reset",
    );
    expect(response.status).toBe(400);
    expect(mocks.backend).not.toHaveBeenCalled();
  });
  it("restablece por token sin crear sesión o devolver tokens", async () => {
    const response = await handlePasswordRequest(
      request("reset", { token, newPassword: "NewPassword123!" }),
      "reset",
    );
    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(mocks.session).not.toHaveBeenCalled();
  });
  it("rechaza el cambio con sesión de otro colegio", async () => {
    mocks.session.mockResolvedValue({ host: "colegio-b.localhost:3000" });
    expect((await handlePasswordRequest(request("change", {}), "change")).status).toBe(401);
    expect(mocks.backend).not.toHaveBeenCalled();
  });
  it("exige token CSRF para cambiar contraseña", async () => {
    expect((await handlePasswordRequest(request("change", {}), "change")).status).toBe(403);
    expect(mocks.backend).not.toHaveBeenCalled();
  });
  it("revoca todas las sesiones y elimina cookie tras cambio exitoso", async () => {
    const response = await handlePasswordRequest(
      request(
        "change",
        { currentPassword: "OldPassword123!", newPassword: "NewPassword123!" },
        { "x-csrf-token": "csrf-test" },
      ),
      "change",
    );
    expect(response.status).toBe(204);
    expect(mocks.backend).toHaveBeenCalledWith(
      "change",
      { currentPassword: "OldPassword123!", newPassword: "NewPassword123!" },
      "colegio-a.localhost:3000",
      "http",
      "private-access",
    );
    expect(mocks.revoke).toHaveBeenCalledWith("user-test");
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
  });
  it("conserva sesión cuando la contraseña actual es incorrecta", async () => {
    mocks.backend.mockResolvedValue({
      ok: false,
      problem: { title: "Contraseña actual incorrecta", status: 400 },
    });
    const response = await handlePasswordRequest(
      request(
        "change",
        { currentPassword: "WrongPassword123!", newPassword: "NewPassword123!" },
        { "x-csrf-token": "csrf-test" },
      ),
      "change",
    );
    expect(response.status).toBe(400);
    expect(mocks.revoke).not.toHaveBeenCalled();
    expect(response.headers.get("set-cookie")).toBeNull();
  });
  it("confirma el cambio y elimina cookie aunque falle la limpieza de Redis", async () => {
    mocks.revoke.mockRejectedValue(new Error("private redis error"));
    const response = await handlePasswordRequest(
      request(
        "change",
        { currentPassword: "OldPassword123!", newPassword: "NewPassword123!" },
        { "x-csrf-token": "csrf-test" },
      ),
      "change",
    );
    expect(response.status).toBe(204);
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(await response.text()).toBe("");
  });
  it.each(["forgot", "reset", "change"] as const)(
    "limita solicitudes en %s aunque Redis no esté disponible",
    async (action) => {
      const body =
        action === "forgot"
          ? { email: "teacher@example.invalid" }
          : action === "reset"
            ? { token, newPassword: "NewPassword123!" }
            : { currentPassword: "OldPassword123!", newPassword: "NewPassword123!" };
      const headers: Record<string, string> =
        action === "change" ? { "x-csrf-token": "csrf-test" } : {};
      for (let attempt = 0; attempt < 10; attempt += 1) {
        expect((await handlePasswordRequest(request(action, body, headers), action)).status).toBe(
          action === "forgot" ? 202 : 204,
        );
      }
      const response = await handlePasswordRequest(request(action, body, headers), action);
      expect(response.status).toBe(429);
      expect(response.headers.get("Retry-After")).toBeTruthy();
      expect(mocks.backend).toHaveBeenCalledTimes(10);
    },
  );
});
