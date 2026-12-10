import { describe, expect, it } from "vitest";
import {
  buildRecoveryCodesText,
  formatManualKey,
  getMfaPromptDismissKey,
  isMfaPromptSuppressedPath,
  normalizeOtpDigits,
  splitOtpDigits,
} from "./mfa-utils";

describe("Utilidades de MFA", () => {
  it("formatea claves Base32 en bloques de 4 caracteres", () => {
    expect(formatManualKey("JBSWY3DPEHPK3PXP")).toBe("JBSW Y3DP EHPK 3PXP");
    expect(formatManualKey("  ABCD 1234  EFGH ")).toBe("ABCD 1234 EFGH");
  });

  it("normaliza y divide códigos OTP de 6 dígitos", () => {
    expect(normalizeOtpDigits("123-456")).toBe("123456");
    expect(normalizeOtpDigits("12ab345678")).toBe("123456");
    expect(splitOtpDigits("42")).toEqual(["4", "2", "", "", "", ""]);
    expect(splitOtpDigits("987654")).toEqual(["9", "8", "7", "6", "5", "4"]);
  });

  it("genera el contenido de texto plano para descargar códigos de recuperación", () => {
    const content = buildRecoveryCodesText(["AAAA-1111", "BBBB-2222"]);
    expect(content).toContain("KNOROOMS");
    expect(content).toContain("1. AAAA-1111");
    expect(content).toContain("2. BBBB-2222");
  });

  it("suprime el modal post-login en rutas de seguridad y acceso", () => {
    expect(isMfaPromptSuppressedPath("/mfa")).toBe(true);
    expect(isMfaPromptSuppressedPath("/school/mfa")).toBe(true);
    expect(isMfaPromptSuppressedPath("/platform/change-password")).toBe(true);
    expect(isMfaPromptSuppressedPath("/login")).toBe(true);
    expect(isMfaPromptSuppressedPath("/")).toBe(false);
    expect(isMfaPromptSuppressedPath("/school/students")).toBe(false);
    expect(isMfaPromptSuppressedPath(null)).toBe(false);
  });

  it("construye la clave de descarte por usuario", () => {
    expect(getMfaPromptDismissKey("user-123")).toBe("knorooms:mfa-prompt-dismissed:user-123");
  });
});
