import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  assignPlacement,
  buildSavePlacementsRequest,
  clearGradeDrafts,
  countDrafts,
  distributePlacement,
  groupPlacementByGrade,
  groupSectionsByGrade,
  isStalePlacementProblem,
  localizePlacementProblem,
  occupancyPercent,
  placementSummaryLabel,
  pruneDrafts,
  remainingSeats,
  type PlacementCandidateDto,
  type PlacementOverviewDto,
  type PlacementSectionDto,
} from "./placement-schemas";

const gradeA = randomUUID();
const gradeB = randomUUID();

function candidate(name: string, gradeLevelId = gradeA): PlacementCandidateDto {
  return {
    studentId: randomUUID(),
    studentCode: "QA-" + name,
    studentFullName: name,
    source: "Reinscription",
    gradeLevelId,
    gradeLevelName: gradeLevelId === gradeA ? "5.º" : "6.º",
    isRepeatingGrade: false,
    promotionResult: null,
    previousSchoolName: null,
  };
}
function section(
  code: string,
  capacity: number,
  activeCount = 0,
  gradeLevelId = gradeA,
): PlacementSectionDto {
  return {
    sectionId: randomUUID(),
    sectionCode: code,
    gradeLevelId,
    gradeLevelName: gradeLevelId === gradeA ? "5.º" : "6.º",
    shift: "Morning",
    capacity,
    activeCount,
  };
}
function overview(
  candidates: PlacementCandidateDto[],
  sections: PlacementSectionDto[],
): PlacementOverviewDto {
  return {
    academicYearId: randomUUID(),
    academicYearCode: "QA-YEAR",
    isClosed: false,
    placedCount: 2,
    candidates,
    sections,
  };
}

describe("agrupación y resumen de ubicación", () => {
  it("agrupa candidatos por grado con orden natural y secciones del grado", () => {
    const b = candidate("Zoe", gradeB);
    const a2 = candidate("Zulema");
    const a1 = candidate("Ana");
    const sa = section("B", 10);
    const sb = section("A", 10, 0, gradeB);
    const sa2 = section("A", 10);
    const groups = groupPlacementByGrade(overview([b, a2, a1], [sa, sb, sa2]));
    expect(groups.map((g) => g.gradeLevelName)).toEqual(["5.º", "6.º"]);
    expect(groups[0]!.candidates.map((c) => c.studentFullName)).toEqual(["Ana", "Zulema"]);
    expect(groups[0]!.sections.map((s) => s.sectionCode)).toEqual(["A", "B"]);
    expect(groupSectionsByGrade([sa, sb, sa2]).map((g) => g.sections.length)).toEqual([2, 1]);
  });

  it("resume por ubicar y ya ubicados", () => {
    expect(placementSummaryLabel(overview([candidate("Ana")], []))).toBe(
      "1 por ubicar · 2 ya ubicados",
    );
  });
});

describe("cupos y borradores", () => {
  it("descuenta ocupación y borradores sin bajar de cero", () => {
    const s = section("A", 10, 8);
    expect(remainingSeats(s, {})).toBe(2);
    expect(remainingSeats(s, { [s.sectionId]: 1 })).toBe(1);
    expect(remainingSeats(s, { [s.sectionId]: 5 })).toBe(0);
    expect(occupancyPercent(s, { [s.sectionId]: 1 })).toBe(90);
    expect(occupancyPercent(section("A", 0), {})).toBe(100);
    expect(occupancyPercent(s, { [s.sectionId]: 9 })).toBe(100);
  });

  it("asigna, reasigna y quita un borrador y bloquea secciones llenas", () => {
    const ana = candidate("Ana"),
      luis = candidate("Luis");
    const s = section("A", 1);
    const data = overview([ana, luis], [s]);
    const first = assignPlacement({}, data, ana.studentId, s.sectionId);
    expect(first).toEqual({ drafts: { [ana.studentId]: s.sectionId }, error: null });
    const blocked = assignPlacement(first.drafts, data, luis.studentId, s.sectionId);
    expect(blocked.drafts).toBe(first.drafts);
    expect(blocked.error).toBe("5.º A no tiene cupos disponibles.");
    expect(assignPlacement(first.drafts, data, ana.studentId, s.sectionId).error).toBeNull();
    expect(assignPlacement(first.drafts, data, ana.studentId, "").drafts).toEqual({});
  });

  it("rechaza una sección de otro grado", () => {
    const ana = candidate("Ana");
    const other = section("A", 5, 0, gradeB);
    const result = assignPlacement({}, overview([ana], [other]), ana.studentId, other.sectionId);
    expect(result.drafts).toEqual({});
    expect(result.error).toContain("no corresponde al grado");
  });
});

describe("repartir en secciones", () => {
  it("llena las secciones en orden según cupos libres", () => {
    const people = ["A", "B", "C", "D", "E"].map((n) => candidate(n));
    const a = section("A", 3, 1);
    const b = section("B", 5);
    const data = overview(people, [b, a]);
    const result = distributePlacement(
      {},
      data,
      gradeA,
      people.map((p) => p.studentId),
    );
    expect(result.unassigned).toBe(0);
    const counts = countDrafts(result.drafts);
    expect(counts[a.sectionId]).toBe(2);
    expect(counts[b.sectionId]).toBe(3);
  });

  it("respeta borradores de otros y reporta estudiantes sin cupo", () => {
    const people = ["A", "B", "C"].map((n) => candidate(n));
    const s = section("A", 2);
    const data = overview(people, [s]);
    const result = distributePlacement({ [people[0]!.studentId]: s.sectionId }, data, gradeA, [
      people[1]!.studentId,
      people[2]!.studentId,
    ]);
    expect(result.unassigned).toBe(1);
    expect(Object.keys(result.drafts)).toHaveLength(2);
  });

  it("redistribuir reemplaza el borrador previo del mismo estudiante e ignora otros grados", () => {
    const ana = candidate("Ana");
    const luis = candidate("Luis", gradeB);
    const a = section("A", 1);
    const data = overview([ana, luis], [a]);
    const result = distributePlacement({ [ana.studentId]: a.sectionId }, data, gradeA, [
      ana.studentId,
      luis.studentId,
    ]);
    expect(result).toEqual({ drafts: { [ana.studentId]: a.sectionId }, unassigned: 0 });
  });

  it("limpia sólo los borradores del grado", () => {
    const ana = candidate("Ana");
    const luis = candidate("Luis", gradeB);
    const data = overview([ana, luis], []);
    expect(clearGradeDrafts({ [ana.studentId]: "x", [luis.studentId]: "y" }, data, gradeA)).toEqual(
      { [luis.studentId]: "y" },
    );
  });
});

describe("solicitud y errores", () => {
  it("construye el cuerpo solo con estudiantes con borrador y sin tenantId", () => {
    const ana = candidate("Ana"),
      luis = candidate("Luis");
    const s = section("A", 5);
    const data = overview([ana, luis], [s]);
    const body = buildSavePlacementsRequest(data, {
      [ana.studentId]: s.sectionId,
      [randomUUID()]: s.sectionId,
    });
    expect(body).toEqual({
      academicYearId: data.academicYearId,
      items: [{ studentId: ana.studentId, sectionId: s.sectionId }],
    });
    expect(body).not.toHaveProperty("tenantId");
  });

  it("descarta borradores inválidos o sin cupo tras recargar", () => {
    const ana = candidate("Ana"),
      luis = candidate("Luis"),
      eva = candidate("Eva");
    const s = section("A", 1);
    const data = overview([ana, luis], [s]);
    expect(
      pruneDrafts(
        {
          [ana.studentId]: s.sectionId,
          [luis.studentId]: s.sectionId,
          [eva.studentId]: s.sectionId,
        },
        data,
      ),
    ).toEqual({ [ana.studentId]: s.sectionId });
  });

  it.each([
    "Placement.InvalidYear",
    "Placement.NotCandidate",
    "Placement.InvalidSection",
    "Placement.GradeMismatch",
    "Enrollment.SectionCapacityExceeded",
    "AcademicYear.Closed",
    "Placement.InvalidBatch",
  ])("traduce %s a un detalle en español", (title) => {
    const result = localizePlacementProblem({ title, status: 409 });
    expect(result.detail).toMatch(/[a-záéíóú]/i);
    expect(result.detail).not.toContain(title);
    expect(result.title).toBe(title);
  });

  it("deja intactos los errores desconocidos y marca los que dejan datos viejos", () => {
    const unknown = { title: "Otro", status: 500 };
    expect(localizePlacementProblem(unknown)).toBe(unknown);
    expect(isStalePlacementProblem({ title: "Placement.NotCandidate", status: 409 })).toBe(true);
    expect(isStalePlacementProblem({ title: "AcademicYear.Closed", status: 409 })).toBe(false);
  });
});
