import { describe, expect, it } from "vitest";
import {
  localizeTechnicalProblem,
  parseCapacity,
  technicalPlanRequestSchema,
  technicalTrackFormSchema,
  toTrackRequest,
  trackToFormValues,
} from "./technical-track-schemas";

const valid = { code: "inf", name: "Informática", capacity: "", isActive: true };

describe("esquema de técnicas", () => {
  it("acepta un cupo vacío como sin límite", () => {
    expect(technicalTrackFormSchema.safeParse(valid).success).toBe(true);
    expect(toTrackRequest(valid)).toEqual({
      code: "INF",
      name: "Informática",
      capacity: null,
      isActive: true,
    });
  });

  it.each([
    ["1", 1],
    ["1000", 1000],
    [" 30 ", 30],
    ["", null],
  ])("interpreta el cupo %j", (text, expected) => {
    expect(parseCapacity(text)).toBe(expected);
  });

  it.each(["0", "1001", "-3", "2.5", "abc"])("rechaza el cupo %j", (capacity) => {
    expect(parseCapacity(capacity)).toBe("invalid");
    expect(technicalTrackFormSchema.safeParse({ ...valid, capacity }).success).toBe(false);
  });

  it("exige código y nombre y respeta sus límites", () => {
    expect(technicalTrackFormSchema.safeParse({ ...valid, code: " " }).success).toBe(false);
    expect(technicalTrackFormSchema.safeParse({ ...valid, name: "" }).success).toBe(false);
    expect(technicalTrackFormSchema.safeParse({ ...valid, code: "A".repeat(21) }).success).toBe(
      false,
    );
    expect(technicalTrackFormSchema.safeParse({ ...valid, name: "N".repeat(121) }).success).toBe(
      false,
    );
    expect(technicalTrackFormSchema.safeParse({ ...valid, code: "A".repeat(20) }).success).toBe(
      true,
    );
  });

  it("convierte una técnica en valores de formulario y de vuelta", () => {
    const track = {
      id: "t1",
      code: "INF",
      name: "Informática",
      capacity: 25,
      isActive: false,
      plans: [],
    };
    expect(trackToFormValues(track)).toEqual({
      code: "INF",
      name: "Informática",
      capacity: "25",
      isActive: false,
    });
    expect(toTrackRequest(trackToFormValues(track)).capacity).toBe(25);
  });

  it("valida el cuerpo del plan", () => {
    expect(technicalPlanRequestSchema.safeParse({ subjectIds: [] }).success).toBe(true);
    expect(technicalPlanRequestSchema.safeParse({ subjectIds: [1] }).success).toBe(false);
  });

  it("traduce los errores conocidos y deja pasar los demás", () => {
    const known = localizeTechnicalProblem({
      title: "TechnicalTrack.DuplicateCode",
      status: 409,
    });
    expect(known.detail).toBe("Ya existe una técnica con ese código.");
    const unknown = { title: "Otra", status: 500, detail: "x" };
    expect(localizeTechnicalProblem(unknown)).toBe(unknown);
  });
});
