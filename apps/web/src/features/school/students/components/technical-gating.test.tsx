import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { StudentDto, StudentEnrollmentDto } from "@/lib/api/types";
import { TechnicalModuleProvider } from "../../modules/technical-module-context";
import { EnrollmentTechnicalTrack } from "./enrollment-technical-track";
import { StudentDirectoryRow } from "./student-directory-row";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));

const latestEnrollment = {
  enrollmentId: "e1",
  academicYearId: "y1",
  academicYearCode: "2026-2027",
  sectionId: "s1",
  sectionCode: "A",
  gradeLevelCode: "4",
  gradeLevelName: "4.º de Secundaria",
  status: "Active" as const,
  requiresTechnicalTrack: true,
  technicalTrackId: null,
  technicalTrackName: null,
};

const student: StudentDto = {
  id: "st1",
  studentCode: "A-1",
  firstName: "Ana",
  lastName: "Pérez",
  fullName: "Ana Pérez",
  birthDate: "2010-01-01",
  sigerdExternalId: null,
  isActive: true,
  guardians: [],
  latestEnrollment,
  createdAtUtc: "2026-01-01T00:00:00Z",
};

const enrollment: StudentEnrollmentDto = {
  id: "e1",
  studentId: "st1",
  studentCode: "A-1",
  studentFullName: "Ana Pérez",
  sigerdExternalId: null,
  academicYearId: "y1",
  academicYearCode: "2026-2027",
  sectionId: "s1",
  sectionCode: "A",
  gradeLevelCode: "4",
  gradeLevelName: "4.º de Secundaria",
  shift: "Morning",
  status: "Active",
  enrolledAtUtc: "2026-08-01T00:00:00Z",
  requiresTechnicalTrack: true,
  technicalTrackId: null,
  technicalTrackName: null,
};

const row = (hidden: boolean, value = student) =>
  renderToStaticMarkup(
    <TechnicalModuleProvider hidden={hidden} writable={!hidden}>
      <StudentDirectoryRow student={value} href="/students/st1" index={0} />
    </TechnicalModuleProvider>,
  );

const track = (hidden: boolean, writable: boolean, value = enrollment, canEdit = true) =>
  renderToStaticMarkup(
    <TechnicalModuleProvider hidden={hidden} writable={writable}>
      <EnrollmentTechnicalTrack
        enrollment={value}
        gradeLevelId="g4"
        canEdit={canEdit}
        csrfToken="csrf"
        onChanged={vi.fn()}
      />
    </TechnicalModuleProvider>,
  );

describe("lista de estudiantes con el módulo de técnicas", () => {
  it("avisa «Sin técnica registrada» cuando el módulo está activo", () => {
    expect(row(false)).toContain("Sin técnica registrada");
  });

  it("Disabled no muestra nada técnico", () => {
    expect(row(true)).not.toContain("técnica");
  });

  it("no avisa a quien ya tiene técnica o se retiró", () => {
    const withTrack = {
      ...student,
      latestEnrollment: {
        ...latestEnrollment,
        technicalTrackId: "t1",
        technicalTrackName: "Informática",
      },
    };
    const withdrawn = {
      ...student,
      latestEnrollment: { ...latestEnrollment, status: "Withdrawn" as const },
    };
    expect(row(false, withTrack)).not.toContain("Sin técnica registrada");
    expect(row(false, withdrawn)).not.toContain("Sin técnica registrada");
  });
});

describe("técnica en la ficha del estudiante", () => {
  it("Disabled no renderiza nada, ni siquiera con permiso de edición", () => {
    expect(track(true, true)).toBe("");
    expect(
      track(true, true, {
        ...enrollment,
        technicalTrackId: "t1",
        technicalTrackName: "Informática",
      }),
    ).toBe("");
  });

  it("Enabled muestra el aviso y permite asignar", () => {
    const html = track(false, true);
    expect(html).toContain("Sin técnica registrada");
    expect(html).toContain("Asignar técnica");
  });

  it("Enabled muestra la técnica actual y permite cambiarla", () => {
    const html = track(false, true, {
      ...enrollment,
      technicalTrackId: "t1",
      technicalTrackName: "Informática",
    });
    expect(html).toContain("Técnica: Informática");
    expect(html).toContain("Cambiar técnica");
  });

  it("ReadOnly muestra el valor pero no permite editar", () => {
    const html = track(false, false, {
      ...enrollment,
      technicalTrackId: "t1",
      technicalTrackName: "Informática",
    });
    expect(html).toContain("Técnica: Informática");
    expect(html).not.toContain("Cambiar técnica");
    expect(html).not.toContain("Asignar técnica");
  });

  it("sin permiso de gestión de matrículas no se edita", () => {
    expect(track(false, true, enrollment, false)).not.toContain("Asignar técnica");
  });

  it("un grado que no exige técnica no muestra nada", () => {
    expect(track(false, true, { ...enrollment, requiresTechnicalTrack: false })).toBe("");
  });
});
