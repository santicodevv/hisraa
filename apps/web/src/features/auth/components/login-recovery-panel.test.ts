import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LoginRecoveryPanel, type LoginRecoveryPanelProps } from "./login-recovery-panel";

function renderRecovery(overrides: Partial<LoginRecoveryPanelProps> = {}) {
  const props: LoginRecoveryPanelProps = {
    variant: "school",
    sent: false,
    busy: false,
    register: (name) => ({ name, onChange: async () => {}, onBlur: async () => {}, ref: () => {} }),
    errors: {},
    problem: null,
    onSubmit: (event) => event.preventDefault(),
    onBack: () => {},
    ...overrides,
  };
  return renderToStaticMarkup(createElement(LoginRecoveryPanel, props));
}

describe("Recuperación dentro del login", () => {
  it.each(["school", "platform"] as const)(
    "mantiene controles locales y accesibles en %s",
    (variant) => {
      const markup = renderRecovery({ variant });
      expect(markup).toContain("Recupera tu acceso");
      expect(markup).toContain('for="login-recovery-email"');
      expect(markup).toContain('autoComplete="email"');
      expect(markup).toContain('tabindex="-1" data-login-focus="true"');
      expect(markup).toContain("Volver al inicio de sesión");
      expect(markup).not.toContain("href=");
      expect(markup).not.toContain('type="password"');
    },
  );

  it("confirma sin revelar existencia de cuenta y conserva el retorno local", () => {
    const markup = renderRecovery({ sent: true });
    expect(markup).toContain("Revisa tu correo");
    expect(markup).toContain("Si existe una cuenta con ese correo");
    expect(markup).toContain('role="status"');
    expect(markup).not.toContain("<form");
    expect(markup).not.toContain("<input");
    expect(markup).toContain("data-login-recovery-back");
  });

  it("bloquea formulario y retorno mientras envía", () => {
    const markup = renderRecovery({ busy: true });
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toContain("Enviando enlace…");
    expect(markup.match(/disabled=""/g)).toHaveLength(3);
  });

  it("asocia el error de validación al correo", () => {
    const markup = renderRecovery({
      errors: { email: { type: "validate", message: "Indique un correo válido." } },
    });
    expect(markup).toContain('aria-describedby="login-recovery-email-error"');
    expect(markup).toContain('id="login-recovery-email-error"');
    expect(markup).toContain("Indique un correo válido.");
  });

  it("describe fallos de recuperación sin confundirlos con login", () => {
    const markup = renderRecovery({
      problem: { title: "Servicio no disponible", status: 503, detail: "Inténtalo de nuevo." },
    });
    expect(markup).toContain("No pudimos enviar el enlace");
    expect(markup).not.toContain("No pudimos iniciar sesión");
  });
});
