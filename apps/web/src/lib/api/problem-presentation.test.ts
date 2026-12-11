import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProblemAlert } from "@/components/api/problem-alert";
import { getProblemPresentation } from "./problem-presentation";

describe("presentación pública de errores", () => {
  it("presenta el conflicto de docente con el detalle humano sin códigos ni diagnósticos", () => {
    const problem = {
      status: 409,
      title: "TeacherAssignment.Duplicate",
      detail: "La asignatura Matemática ya tiene un docente asignado en 1.º A.",
      traceId: "private-trace",
    };
    expect(getProblemPresentation(problem).message).toBe(problem.detail);
    const html = renderToStaticMarkup(createElement(ProblemAlert, { problem }));
    expect(html).toContain(problem.detail);
    expect(html).not.toContain("TeacherAssignment.Duplicate");
    expect(html).not.toContain("HTTP");
    expect(html).not.toContain("private-trace");
  });
  it.each([
    { status: 409, title: "TeacherAssignment.Duplicate" },
    { status: 400, title: "Bad Request", detail: "System.Exception: private diagnostics" },
    { status: 500, title: "Internal Server Error", detail: "password=private-value" },
    {
      status: 503,
      title: "Service Unavailable",
      detail: "Información interna que no corresponde al usuario",
    },
  ])("ofrece una explicación segura para $status $title", (problem) => {
    const result = getProblemPresentation(problem);
    expect(result.message.length).toBeGreaterThan(15);
    expect(result.message).not.toContain(problem.title);
    if (problem.detail) expect(result.message).not.toContain(problem.detail);
  });
  it("conserva las validaciones sin exponer nombres técnicos de propiedades", () => {
    const problem = {
      status: 400,
      title: "Validation Failed",
      detail: "Uno o más campos contienen errores de validación.",
      errors: {
        teacherMembershipId: ["Selecciona un docente activo."],
        weeklyHours: ["Las horas deben ser mayores que cero."],
      },
    };
    expect(getProblemPresentation(problem).message).toBe(
      "Selecciona un docente activo.\nLas horas deben ser mayores que cero.",
    );
    const html = renderToStaticMarkup(createElement(ProblemAlert, { problem }));
    expect(html).toContain("Selecciona un docente activo.");
    expect(html).toContain("Las horas deben ser mayores que cero.");
    expect(html).not.toContain("teacherMembershipId");
    expect(html).not.toContain("weeklyHours");
  });
  it("distingue MFA, falta de permiso, cuenta bloqueada y colegio suspendido", () => {
    expect(
      getProblemPresentation({
        status: 403,
        title: "Forbidden",
        type: "https://hisraa.example/problems/mfa-required",
      }).title,
    ).toBe("Verifica tu identidad");
    expect(getProblemPresentation({ status: 403, title: "Forbidden" }).title).toContain("permiso");
    expect(
      getProblemPresentation({ status: 423, title: "Invitation.Account.Locked" }).title,
    ).not.toContain("colegio");
    expect(getProblemPresentation({ status: 423, title: "Institution Suspended" }).title).toBe(
      "El colegio está suspendido",
    );
  });
});
