import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { useSectionTutor } from "../hooks/use-section-tutor";
import { SectionTutorPanel } from "./section-tutor-panel";
import { assignSectionTutor, getSectionTutor } from "../api/academic-api";
const mocks = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock("@/lib/api/bff-client", () => ({ bffFetch: mocks.fetch }));
describe("asignación de docente tutor por sección", () => {
  it("usa únicamente docentes activos y el select con búsqueda existente", () => {
    function Harness() {
      const state = useSectionTutor("csrf");
      return createElement(SectionTutorPanel, {
        state: {
          ...state,
          loaded: true,
          section: {
            id: "section",
            academicYearId: "year",
            academicYearCode: "2026-2027",
            gradeLevelId: "grade",
            gradeLevelCode: "P1",
            gradeLevelName: "Primero",
            code: "A",
            shift: "Morning",
            capacity: 30,
            assignedSubjectsCount: 1,
            createdAtUtc: "2026-08-01T00:00:00Z",
          },
        },
        members: [
          {
            membershipId: "teacher",
            displayName: "Docente elegible",
            status: "Active",
            roles: ["Teacher"],
          },
          {
            membershipId: "admin",
            displayName: "Administrador sin rol docente",
            status: "Active",
            roles: ["InstitutionAdmin"],
          },
          {
            membershipId: "revoked",
            displayName: "Docente revocado",
            status: "Revoked",
            roles: ["Teacher"],
          },
        ],
      });
    }
    const html = renderToStaticMarkup(createElement(Harness));
    expect(html).toContain("Docente elegible");
    expect(html).toContain("Buscar docente tutor…");
    expect(html).not.toContain("Administrador sin rol docente");
    expect(html).not.toContain("Docente revocado");
    expect(html).toContain("único docente tutor por año escolar");
  });
  it("consulta y asigna el vínculo sin escribir roles generales ni enviar tenant", async () => {
    await getSectionTutor("section/id");
    expect(mocks.fetch).toHaveBeenLastCalledWith("tenant/academic/sections/section%2Fid/tutor");
    await assignSectionTutor("section/id", "teacher", "csrf");
    expect(mocks.fetch).toHaveBeenLastCalledWith("tenant/academic/sections/section%2Fid/tutor", {
      method: "PUT",
      body: { teacherMembershipId: "teacher" },
      csrfToken: "csrf",
    });
  });
});
