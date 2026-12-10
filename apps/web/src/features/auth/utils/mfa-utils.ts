export const MFA_OTP_LENGTH = 6;

export function formatManualKey(key: string): string {
  return key
    .replace(/\s+/g, "")
    .replace(/(.{4})/g, "$1 ")
    .trim();
}

export function normalizeOtpDigits(raw: string, length = MFA_OTP_LENGTH): string {
  return raw.replace(/\D/g, "").slice(0, length);
}

export function splitOtpDigits(value: string, length = MFA_OTP_LENGTH): string[] {
  const digits = normalizeOtpDigits(value, length);
  return Array.from({ length }, (_, index) => digits[index] ?? "");
}

export function buildRecoveryCodesText(codes: string[]): string {
  const header = [
    "KNOROOMS — Códigos de recuperación (Autenticación en dos pasos)",
    "================================================================",
    "Guarda este archivo en un lugar seguro. Cada código es de un solo uso.",
    "",
  ];
  const numbered = codes.map((code, index) => `${index + 1}. ${code}`);
  return [...header, ...numbered, ""].join("\n");
}

export function downloadRecoveryCodesFile(codes: string[]): void {
  const content = buildRecoveryCodesText(codes);
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "knorooms-codigos-recuperacion.txt";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

const SUPPRESSED_SEGMENTS = new Set(["mfa", "change-password", "login"]);

export function isMfaPromptSuppressedPath(pathname: string | null): boolean {
  if (!pathname) return false;
  const segments = pathname
    .split("/")
    .map((segment) => segment.trim().toLowerCase())
    .filter(Boolean);
  return segments.some((segment) => SUPPRESSED_SEGMENTS.has(segment));
}

export function getMfaPromptDismissKey(userId: string): string {
  return `knorooms:mfa-prompt-dismissed:${userId}`;
}
