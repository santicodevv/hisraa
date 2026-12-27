import { describe, expect, it } from "vitest";
import { resolveSettingsSection, settingsTabs } from "./settings-tabs";

const enabled = (code: string) => ({
  code,
  name: code,
  canRead: true,
  canWrite: true,
  reason: null,
});
const manager = ["institution.academic.manage"];

describe("pestañas de configuración", () => {
  it("Calificación exige permiso y módulo; Boletín, su módulo", () => {
    const all = settingsTabs(manager, [enabled("grading"), enabled("reportcards")]);
    expect(all.map((item) => item.label)).toEqual([
      "Colegio",
      "Calificación",
      "Boletín",
      "Módulos",
      "Mi acceso",
    ]);
    expect(settingsTabs([], [enabled("grading")]).map((item) => item.tab)).toEqual([
      "school",
      "modules",
      "access",
    ]);
  });

  it("no oculta nada por módulo si no se pudieron consultar", () => {
    expect(settingsTabs(manager, null)).toHaveLength(5);
  });

  it("vuelve a Colegio si la sección no existe o no está disponible", () => {
    const tabs = settingsTabs([], []);
    expect(resolveSettingsSection("report-cards", tabs)).toBe("school");
    expect(resolveSettingsSection("grading", settingsTabs(manager, null))).toBe("school");
    expect(resolveSettingsSection("unknown", tabs)).toBe("school");
    expect(resolveSettingsSection("tools", tabs)).toBe("modules");
    expect(resolveSettingsSection("access", tabs)).toBe("access");
  });
});
