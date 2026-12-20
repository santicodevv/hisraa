import { describe, expect, it } from "vitest";
import {
  buildPlanDrafts,
  formatCapacity,
  formatModuleCount,
  formatTrackStatus,
  isPlanDirty,
  shortGradeName,
  summarizePlans,
  toggleSubject,
} from "./technical-track-view";

describe("vista de técnicas", () => {
  it("muestra el cupo y el estado", () => {
    expect(formatCapacity(null)).toBe("Sin límite");
    expect(formatCapacity(30)).toBe("30");
    expect(formatTrackStatus(true)).toBe("Activa");
    expect(formatTrackStatus(false)).toBe("Inactiva");
  });

  it("resume el plan por grado", () => {
    expect(shortGradeName("4.º de Secundaria")).toBe("4.º");
    expect(shortGradeName("Bachillerato")).toBe("Bachillerato");
    expect(formatModuleCount(0)).toBe("sin módulos");
    expect(formatModuleCount(1)).toBe("1 módulo");
    expect(
      summarizePlans([
        { gradeLevelId: "a", gradeLevelName: "4.º de Secundaria", subjectIds: ["x", "y"] },
        { gradeLevelId: "b", gradeLevelName: "5.º de Secundaria", subjectIds: [] },
      ]),
    ).toEqual(["4.º: 2 módulos", "5.º: sin módulos"]);
  });

  it("marca y desmarca materias y detecta cambios sin importar el orden", () => {
    expect(toggleSubject(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleSubject(["a", "b"], "a")).toEqual(["b"]);
    expect(isPlanDirty(["a", "b"], ["b", "a"])).toBe(false);
    expect(isPlanDirty(["a"], ["a", "b"])).toBe(true);
    expect(isPlanDirty(["a"], ["b"])).toBe(true);
  });

  it("copia el plan guardado como borrador", () => {
    const track = {
      id: "t",
      code: "INF",
      name: "Informática",
      capacity: null,
      isActive: true,
      plans: [{ gradeLevelId: "g4", gradeLevelName: "4.º", subjectIds: ["s1"] }],
    };
    const drafts = buildPlanDrafts(track);
    drafts.g4!.push("s2");
    expect(track.plans[0]!.subjectIds).toEqual(["s1"]);
  });
});
