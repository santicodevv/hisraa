import { describe, expect, it } from "vitest";
import {
  NO_TECHNICAL_TRACK,
  isTechnicalGrade,
  lacksTechnicalTrack,
  localizeTechnicalAssignmentProblem,
  localizeTechnicalEnrollmentProblem,
  placementTechnicalWarning,
  seatsLabel,
  technicalTrackOptions,
  toTrackId,
  type TechnicalAvailabilityDto,
} from "./technical-enrollment-schemas";
import { formatOccupancy, summarizeOccupancy } from "./technical-track-view";

const track = (overrides: Partial<TechnicalAvailabilityDto> = {}): TechnicalAvailabilityDto => ({
  id: "t1",
  code: "INF",
  name: "Informática",
  capacity: 45,
  enrolledCount: 38,
  remainingSeats: 7,
  hasPlan: true,
  ...overrides,
});

describe("cupo de las técnicas", () => {
  it("describe los cupos que quedan, sin límite o sin cupo", () => {
    expect(seatsLabel(track())).toBe("quedan 7");
    expect(seatsLabel(track({ remainingSeats: 1 }))).toBe("queda 1");
    expect(seatsLabel(track({ remainingSeats: null }))).toBe("sin límite");
    expect(seatsLabel(track({ remainingSeats: 0 }))).toBe("sin cupo");
  });

  it("arma las opciones y deshabilita la técnica llena", () => {
    const options = technicalTrackOptions([
      track(),
      track({ id: "t2", name: "Contabilidad", remainingSeats: 0 }),
      track({ id: "t3", name: "Salud", remainingSeats: null }),
    ]);
    expect(options).toEqual([
      { value: "t1", label: "Informática — quedan 7", disabled: false },
      { value: "t2", label: "Contabilidad — sin cupo", disabled: true },
      { value: "t3", label: "Salud — sin límite", disabled: false },
    ]);
  });

  it("no bloquea la técnica llena que el estudiante ya tiene", () => {
    const full = track({ id: "t2", remainingSeats: 0 });
    expect(technicalTrackOptions([full], "t2")).toEqual([
      { value: "t2", label: "Informática — actual", disabled: false },
    ]);
  });

  it("vacío significa quitar la técnica", () => {
    expect(toTrackId(NO_TECHNICAL_TRACK)).toBeNull();
    expect(toTrackId("t1")).toBe("t1");
  });
});

describe("grado técnico y aviso de técnica faltante", () => {
  it("usa la modalidad si se conoce y, si no, deduce del plan", () => {
    expect(isTechnicalGrade("TechnicalProfessional", [])).toBe(true);
    expect(isTechnicalGrade("Academic", [track()])).toBe(false);
    expect(isTechnicalGrade(undefined, [track()])).toBe(true);
    expect(isTechnicalGrade(undefined, [track({ hasPlan: false })])).toBe(false);
    expect(isTechnicalGrade(undefined, [])).toBe(false);
  });

  it("avisa solo si el grado exige técnica y la matrícula sigue vigente", () => {
    const base = { requiresTechnicalTrack: true, technicalTrackId: null, status: "Active" };
    expect(lacksTechnicalTrack(base)).toBe(true);
    expect(lacksTechnicalTrack({ ...base, status: "PreEnrolled" })).toBe(true);
    expect(lacksTechnicalTrack({ ...base, technicalTrackId: "t1" })).toBe(false);
    expect(lacksTechnicalTrack({ ...base, status: "Withdrawn" })).toBe(false);
    expect(lacksTechnicalTrack({ ...base, status: "Transferred" })).toBe(false);
    expect(lacksTechnicalTrack({ ...base, requiresTechnicalTrack: false })).toBe(false);
  });

  it("un colegio sin el módulo no recibe los campos y nunca ve el aviso", () => {
    expect(lacksTechnicalTrack({ status: "Active" })).toBe(false);
    expect(lacksTechnicalTrack(null)).toBe(false);
  });
});

describe("errores de técnica en español", () => {
  it.each([
    ["TechnicalEnrollment.CapacityExceeded", "cupo"],
    ["TechnicalEnrollment.GradeNotTechnical", "Técnico-Profesional"],
    ["TechnicalEnrollment.TrackInactive", "inactiva"],
    ["TechnicalEnrollment.EnrollmentInactive", "retirada"],
  ])("traduce %s", (title, text) => {
    expect(localizeTechnicalEnrollmentProblem({ title, status: 409 }).detail).toContain(text);
    expect(localizeTechnicalAssignmentProblem({ title, status: 409 }).detail).toContain(text);
  });

  it("los errores de cambio solo se traducen al cambiar la técnica", () => {
    const closed = { title: "AcademicYear.Closed", status: 409, detail: "original" };
    expect(localizeTechnicalEnrollmentProblem(closed).detail).toBe("original");
    expect(localizeTechnicalAssignmentProblem(closed).detail).toContain("cerrado");
    expect(
      localizeTechnicalAssignmentProblem({ title: "Enrollment.SameTechnicalTrack", status: 409 })
        .detail,
    ).toContain("ya está");
  });

  it("deja intacto un error desconocido", () => {
    const problem = { title: "Otro", status: 500, detail: "x" };
    expect(localizeTechnicalAssignmentProblem(problem)).toBe(problem);
  });
});

describe("colocación al año siguiente", () => {
  it("avisa cuando la técnica copiada no tiene plan en el grado nuevo", () => {
    expect(
      placementTechnicalWarning({
        technicalTrackName: "Informática",
        technicalTrackWithoutPlan: true,
        gradeLevelName: "6.º de Secundaria",
      }),
    ).toBe("Informática no tiene plan en 6.º");
  });

  it("no avisa sin técnica o con plan", () => {
    const grade = { gradeLevelName: "6.º de Secundaria" };
    expect(placementTechnicalWarning({ ...grade, technicalTrackWithoutPlan: true })).toBeNull();
    expect(
      placementTechnicalWarning({
        ...grade,
        technicalTrackName: "Informática",
        technicalTrackWithoutPlan: false,
      }),
    ).toBeNull();
    expect(placementTechnicalWarning({ ...grade, technicalTrackName: "Informática" })).toBeNull();
  });
});

describe("ocupación por grado", () => {
  const plan = { gradeLevelId: "g4", gradeLevelName: "4.º de Secundaria", subjectIds: [] };
  it("muestra ocupados sobre cupo, o inscritos sin límite", () => {
    expect(formatOccupancy({ ...plan, enrolledCount: 38 }, 45)).toBe("4.º: 38/45");
    expect(formatOccupancy({ ...plan, enrolledCount: 38 }, null)).toBe("4.º: 38 inscritos");
    expect(formatOccupancy({ ...plan, enrolledCount: 1 }, null)).toBe("4.º: 1 inscrito");
  });

  it("sin año consultado no inventa ocupación", () => {
    expect(formatOccupancy(plan, 45)).toBeNull();
    expect(summarizeOccupancy([plan], 45)).toEqual([]);
  });
});
