import { describe, expect, it } from "vitest";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "./password-schemas";
import { resolveProxyRouting } from "@/lib/tenancy/host";

describe("Contratos de recuperación y cambio de contraseña", () => {
  it("acepta el código del correo y rechaza enlaces sin su firma completa", () => {
    const token = `${"a".repeat(32)}.${"B".repeat(64)}`;
    expect(resetPasswordSchema.safeParse({ token, newPassword: "NewPassword123!" }).success).toBe(
      true,
    );
    expect(
      resetPasswordSchema.safeParse({ token: token.slice(1), newPassword: "NewPassword123!" })
        .success,
    ).toBe(false);
  });

  it("permite verificar una contraseña histórica larga sin permitir crear otra de esa longitud", () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "a".repeat(256),
        newPassword: "NewPassword123!",
      }).success,
    ).toBe(true);
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "CurrentPassword123!",
        newPassword: `A1${"a".repeat(127)}`,
      }).success,
    ).toBe(false);
  });

  it("rechaza correos que superan el límite del servicio", () => {
    expect(
      forgotPasswordSchema.safeParse({ email: `${"a".repeat(245)}@example.com` }).success,
    ).toBe(false);
  });

  it.each(["forgot-password", "reset-password", "change-password"])(
    "resuelve %s en cada superficie y mantiene internas las rutas de implementación",
    (path) => {
      const options = { baseDomain: "localhost" };
      expect(resolveProxyRouting("localhost:3000", `/${path}`, options).type).toBe("next");
      expect(resolveProxyRouting("admin.localhost:3000", `/${path}`, options)).toMatchObject({
        type: "rewrite",
        targetPathname: `/platform/${path}`,
      });
      expect(resolveProxyRouting("colegio-a.localhost:3000", `/${path}`, options)).toMatchObject({
        type: "rewrite",
        targetPathname: `/school/${path}`,
      });
      expect(resolveProxyRouting("localhost:3000", `/school/${path}`, options).type).toBe(
        "not-found",
      );
    },
  );
});
