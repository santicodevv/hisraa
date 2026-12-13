import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { EnrollmentRecord, EnrollmentSection } from "./enrollment-types";
import {
  deriveEnrollmentYears,
  selectEnrollmentSections,
  selectSectionEnrollments,
} from "./enrollment-selectors";

const yearA = randomUUID(),
  yearB = randomUUID();
function section(overrides: Partial<EnrollmentSection> = {}): EnrollmentSection {
  return {
    sectionId: randomUUID(),
    academicYearId: yearA,
    academicYearCode: "QA-A",
    isAcademicYearClosed: false,
    gradeLevelName: "Primero de prueba",
    sectionCode: "A",
    shift: "Morning",
    capacity: 20,
    activeEnrollmentsCount: 0,
    availableSeats: 20,
    ...overrides,
  };
}
interface Person {
  id: string;
  studentCode: string;
  fullName: string;
}
function student(overrides: Partial<Person> = {}): Person {
  return {
    id: randomUUID(),
    studentCode: "QA-" + randomUUID().slice(0, 8),
    fullName: "José de prueba",
    ...overrides,
  };
}
function record(person: Person, overrides: Partial<EnrollmentRecord> = {}): EnrollmentRecord {
  return {
    id: randomUUID(),
    studentId: person.id,
    studentCode: person.studentCode,
    studentFullName: person.fullName,
    academicYearId: yearA,
    sectionId: randomUUID(),
    status: "Active",
    enrolledAtUtc: "2026-11-25T00:00:00Z",
    ...overrides,
  };
}

describe("selección de matrículas por año y sección", () => {
  it("usa el catálogo de años disponible incluso si está vacío", () => {
    const sections = [section()];
    expect(deriveEnrollmentYears([], sections)).toEqual([]);
    const years = [{ id: yearB, code: "QA-B", isClosed: true }];
    expect(deriveEnrollmentYears(years, sections)).toEqual(years);
  });

  it("si no hay permiso académico deriva años sólo desde metadatos reales y sin duplicarlos", () => {
    const sections = [
      section(),
      section(),
      section({ academicYearId: yearB, academicYearCode: "QA-B", isAcademicYearClosed: true }),
    ];
    expect(deriveEnrollmentYears(null, sections)).toEqual([
      { id: yearA, code: "QA-A", isClosed: false },
      { id: yearB, code: "QA-B", isClosed: true },
    ]);
    expect(deriveEnrollmentYears(null, [])).toEqual([]);
  });

  it("filtra secciones por año", () => {
    const available = section();
    const full = section({ availableSeats: 0, activeEnrollmentsCount: 20 });
    const closed = section({ isAcademicYearClosed: true });
    const otherYear = section({ academicYearId: yearB });
    const sections = [available, full, closed, otherYear];
    expect(selectEnrollmentSections(sections, yearA)).toEqual([available, full, closed]);
  });

  it("el listado de una sección muestra sólo matrículas activas de esa sección", () => {
    const target = randomUUID(),
      person = student();
    const active = record(person, { sectionId: target });
    const withdrawn = record(person, { sectionId: target, status: "Withdrawn" });
    const foreignSection = record(person);
    expect(selectSectionEnrollments([active, withdrawn, foreignSection], target, "")).toEqual([
      active,
    ]);
  });

  it("busca nombre y código sin perder acentos o distinguir mayúsculas", () => {
    const person = student({ studentCode: "QA-CODE" }),
      target = randomUUID();
    const enrollment = record(person, { sectionId: target });
    expect(selectSectionEnrollments([enrollment], target, "  JOSE ")).toEqual([enrollment]);
    expect(selectSectionEnrollments([enrollment], target, "qa-code")).toEqual([enrollment]);
    expect(selectSectionEnrollments([enrollment], target, "ausente")).toEqual([]);
  });
});
