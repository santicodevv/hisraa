import { describe, expect, it } from "vitest";
import {
  getActiveSchoolNavigationItem,
  getDeniedSchoolNavItem,
  getHiddenModuleNavItem,
  getSchoolNavigationItems,
  normalizeSchoolPath,
} from "./school-navigation";
import type { ModuleAccess } from "@/features/subscriptions/schemas/subscription-schemas";

describe("navegación escolar", () => {
  it("mantiene Inicio disponible sin conceder acceso a módulos sin permiso", () => {
    expect(getSchoolNavigationItems([]).map((item) => item.href)).toEqual(["/"]);
    expect(
      getSchoolNavigationItems(["institution.students.write"]).map((item) => item.href),
    ).toEqual(["/"]);
  });

  it("muestra Estudiantes y Responsables solo con el permiso de cada pestaña", () => {
    expect(getSchoolNavigationItems(["institution.students.read"]).map((i) => i.href)).toEqual([
      "/",
      "/students",
      "/students/admissions",
      "/students/reinscriptions",
    ]);
    const items = getSchoolNavigationItems([
      "institution.students.read",
      "institution.guardians.read",
    ]);
    expect(items.map((item) => item.href)).toEqual([
      "/",
      "/students",
      "/students/admissions",
      "/students/reinscriptions",
      "/guardians",
    ]);
    expect(items.filter((item) => item.group).every((item) => item.group === "Estudiantes")).toBe(
      true,
    );
  });

  it("muestra Cursos con el permiso de la pestaña y retira Ubicación en cursos", () => {
    const items = getSchoolNavigationItems(["institution.academic.courses.read"]);
    expect(items.find((entry) => entry.href === "/academic/courses")?.label).toBe("Cursos");
    expect(items.some((entry) => entry.href === "/enrollments")).toBe(false);
    expect(getSchoolNavigationItems([]).some((entry) => entry.label === "Cursos")).toBe(false);
  });

  it("el detalle de un curso mantiene activa la pestaña Cursos y exige su permiso", () => {
    const items = getSchoolNavigationItems(["institution.academic.courses.read"]);
    expect(getActiveSchoolNavigationItem(items, "/academic/courses/abc")?.href).toBe(
      "/academic/courses",
    );
    expect(getDeniedSchoolNavItem("/academic/courses/abc", [])?.label).toBe("Cursos");
    expect(getDeniedSchoolNavItem("/academic/courses", ["institution.academic.courses.read"])).toBe(
      null,
    );
  });

  it("el docente por defecto no tiene una pantalla de Calificaciones en el menú", () => {
    const teacher = [
      "institution.context.read",
      "institution.academic.read",
      "institution.attendance.read",
      "institution.attendance.record",
      "institution.grading.read",
      "institution.grading.record",
      "institution.grading.publish",
    ];
    const paths = getSchoolNavigationItems(teacher).map((item) => item.href);
    expect(paths).toEqual(expect.arrayContaining(["/"]));
    expect(paths).not.toContain("/grading");
    expect(paths).not.toContain("/attendance");
    expect(paths).not.toContain("/students");
    expect(paths).not.toContain("/academic/years");
    expect(paths.some((path) => path.startsWith("/academic"))).toBe(false);
  });

  it("Técnicas solo existe si el colegio contrató el módulo", () => {
    const permissions = ["institution.academic.grades.read"];
    const state = (code: string, enabled: boolean): ModuleAccess =>
      ({
        code,
        state: enabled ? "Enabled" : "Disabled",
        canRead: enabled,
        canWrite: enabled,
      }) as ModuleAccess;
    const hrefs = (modules?: ModuleAccess[] | null) =>
      getSchoolNavigationItems(permissions, [], modules).map((item) => item.href);
    expect(hrefs([state("academic", true), state("technical", true)])).toContain(
      "/academic/technical-tracks",
    );
    expect(hrefs([state("academic", true), state("technical", false)])).not.toContain(
      "/academic/technical-tracks",
    );
    expect(hrefs([state("academic", true)])).not.toContain("/academic/technical-tracks");
    expect(hrefs(null)).toContain("/academic/technical-tracks");
    expect(
      getHiddenModuleNavItem("/academic/technical-tracks", [state("academic", true)])?.label,
    ).toBe("Técnicas");
    expect(
      getHiddenModuleNavItem("/academic/technical-tracks", [state("technical", true)]),
    ).toBeNull();
  });

  it("muestra cada pestaña académica por separado", () => {
    const paths = getSchoolNavigationItems(["institution.academic.subjects.read"]).map(
      (item) => item.href,
    );
    expect(paths).toEqual(["/", "/academic/subjects"]);
  });

  it("bloquea la entrada por URL a pestañas que el rol no incluye", () => {
    const teacher = ["institution.academic.read", "institution.attendance.read"];
    expect(getDeniedSchoolNavItem("/students", teacher)?.label).toBe("Estudiantes");
    expect(getDeniedSchoolNavItem("/students/abc?tab=1", teacher)?.label).toBe("Estudiantes");
    expect(getDeniedSchoolNavItem("/school/academic/years", teacher)?.label).toBe("Años escolares");
    expect(getDeniedSchoolNavItem("/academic/sections/x", teacher)?.label).toBe(
      "Grados y secciones",
    );
    expect(getDeniedSchoolNavItem("/", teacher)).toBeNull();
    expect(getDeniedSchoolNavItem("/roles", ["institution.roles.manage"])?.label).toBe("Roles");
  });

  it("no introduce roles sin rol administrador ni auditoría ni soporte al mostrar los ajustes autorizados", () => {
    const items = getSchoolNavigationItems([
      "institution.context.read",
      "institution.members.read",
      "institution.grading.read",
      "institution.academic.manage",
      "institution.roles.manage",
      "institution.support-access.read",
      "institution.audit.read",
    ]);
    const paths = items.map((item) => item.href);
    expect(paths).toContain("/settings");
    expect(paths).not.toContain("/settings/policies");
    expect(paths).toContain("/members");
    expect(paths).toContain("/moodle");
    expect(paths).not.toContain("/roles");
    expect(paths).not.toContain("/audit");
    expect(paths).not.toContain("/support-access");
  });

  it("muestra Roles justo después de Usuarios únicamente a administradores con permiso de gestión", () => {
    const adminRoles = [{ code: "InstitutionAdmin" }];
    const items = getSchoolNavigationItems(
      ["institution.context.read", "institution.members.read", "institution.roles.manage"],
      adminRoles,
    );
    const paths = items.map((item) => item.href);
    expect(paths.indexOf("/roles")).toBe(paths.indexOf("/members") + 1);
    expect(items.find((item) => item.href === "/roles")?.group).toBe("Ajustes");

    const withoutPermission = getSchoolNavigationItems(
      ["institution.context.read", "institution.members.read"],
      adminRoles,
    );
    expect(withoutPermission.map((item) => item.href)).not.toContain("/roles");

    const nonAdmin = getSchoolNavigationItems(
      ["institution.context.read", "institution.roles.manage"],
      [{ code: "Teacher" }],
    );
    expect(nonAdmin.map((item) => item.href)).not.toContain("/roles");
  });

  it.each([
    ["/school", "/"],
    ["/school/academic", "/academic/years"],
    ["/school/evaluations", "/academic/courses"],
    ["/academic/sections/section-id", "/academic/grades"],
  ])("normaliza la ruta heredada %s a %s", (path, expected) => {
    expect(normalizeSchoolPath(path)).toBe(expected);
  });

  it("mantiene activa Configuración al abrir su pestaña Calificación", () => {
    const items = getSchoolNavigationItems([
      "institution.context.read",
      "institution.grading.read",
      "institution.academic.manage",
    ]);
    const active = getActiveSchoolNavigationItem(items, "/school/settings/policies/policy-id");
    expect(active?.href).toBe("/settings");
    expect(active?.group).toBe("Ajustes");
  });

  it("protege la ruta de Calificación aunque no salga en el menú", () => {
    const path = "/settings/policies/new";
    expect(getDeniedSchoolNavItem(path, ["institution.context.read"])?.label).toBe(
      "Reglas de calificación",
    );
    expect(getDeniedSchoolNavItem(path, ["institution.academic.manage"])).toBeNull();
    const grading = { code: "grading", name: "Notas", canRead: false, canWrite: false };
    expect(getHiddenModuleNavItem(path, [{ ...grading, reason: null }])?.href).toBe(
      "/settings/policies",
    );
  });

  it("un docente con lectura de notas no obtiene administración de políticas", () => {
    const paths = getSchoolNavigationItems([
      "institution.grading.read",
      "institution.report-cards.read",
      "institution.report-cards.review",
    ]).map((item) => item.href);
    expect(paths).not.toContain("/grading");
    expect(paths).not.toContain("/settings/policies");
  });

  it("mantiene activo Estudiantes al abrir una ficha sin confundir prefijos de otras rutas", () => {
    const items = getSchoolNavigationItems(["institution.students.read"]);
    expect(getActiveSchoolNavigationItem(items, "/students/student-id")?.href).toBe("/students");
    expect(getActiveSchoolNavigationItem(items, "/students-export")?.href).toBe("/");
  });

  it("no activa una ruta a la que la cuenta no puede acceder", () => {
    const items = getSchoolNavigationItems([]);
    expect(getActiveSchoolNavigationItem(items, "/academic/years")?.href).toBe("/");
    expect(getActiveSchoolNavigationItem([], "/students")).toBeUndefined();
  });

  describe("módulos contratados", () => {
    const moduleOf = (code: string, state: ModuleAccess["state"]): ModuleAccess => ({
      code,
      name: code,
      canRead: state !== "Disabled",
      canWrite: state === "Enabled",
      reason: null,
      state,
    });
    const everything = [
      "institution.students.read",
      "institution.academic.courses.read",
      "institution.academic.subjects.read",
      "institution.report-cards.read",
      "institution.academic.manage",
    ];
    const withoutReportCards = [
      moduleOf("students", "Enabled"),
      moduleOf("academic", "Enabled"),
      moduleOf("enrollments", "Enabled"),
      moduleOf("grading", "Enabled"),
      moduleOf("reportcards", "Disabled"),
      moduleOf("moodle", "Disabled"),
    ];

    it("oculta del menú las pestañas de un módulo no contratado", () => {
      const paths = getSchoolNavigationItems(everything, [], withoutReportCards).map((i) => i.href);
      expect(paths).not.toContain("/report-cards");
      expect(paths).toContain("/academic/courses");
    });

    it("mantiene visible un módulo en solo lectura", () => {
      const readOnly = withoutReportCards.map((m) =>
        m.code === "reportcards" ? moduleOf("reportcards", "ReadOnly") : m,
      );
      const paths = getSchoolNavigationItems(everything, [], readOnly).map((i) => i.href);
      expect(paths).toContain("/report-cards");
    });

    it("no oculta nada si no se conocen los módulos", () => {
      const paths = getSchoolNavigationItems(everything, [], null).map((i) => i.href);
      expect(paths).toContain("/report-cards");
    });

    it("reinscripciones y exámenes pendientes dependen de matrículas", () => {
      const noEnrollments = withoutReportCards.map((m) =>
        m.code === "enrollments" ? moduleOf("enrollments", "Disabled") : m,
      );
      expect(getHiddenModuleNavItem("/students/reinscriptions", noEnrollments)?.label).toBe(
        "Reinscripciones",
      );
      expect(getHiddenModuleNavItem("/academic/pending-exams", noEnrollments)?.label).toBe(
        "Exámenes pendientes",
      );
      expect(getHiddenModuleNavItem("/students", noEnrollments)).toBeNull();
    });

    it("la URL directa de un módulo no contratado se trata como inexistente", () => {
      expect(getHiddenModuleNavItem("/report-cards/abc", withoutReportCards)?.label).toBe(
        "Boletines",
      );
      expect(getHiddenModuleNavItem("/school/report-cards", withoutReportCards)?.label).toBe(
        "Boletines",
      );
      expect(getHiddenModuleNavItem("/academic/courses", withoutReportCards)).toBeNull();
      expect(getHiddenModuleNavItem("/report-cards", null)).toBeNull();
    });
  });
});
