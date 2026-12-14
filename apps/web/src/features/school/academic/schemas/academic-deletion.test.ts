import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deleteAcademicItem } from "../api/academic-api";
import { academicDeletionCopy, describeAcademicDeletionProblem } from "./academic-deletion";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("eliminación de estructura académica", () => {
  it.each([
    { kind: "year" as const, path: "years" },
    { kind: "grade" as const, path: "grade-levels" },
    { kind: "section" as const, path: "sections" },
    { kind: "subject" as const, path: "subjects" },
    { kind: "assignment" as const, path: "teacher-assignments" },
  ])("envía DELETE de $kind por BFF con CSRF y sin institución", async ({ kind, path }) => {
    const csrf = randomUUID();
    const id = randomUUID();
    const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetcher);
    expect((await deleteAcademicItem(kind, id, csrf)).ok).toBe(true);
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(init.headers);
    expect(url).toBe(`/api/bff/tenant/academic/${path}/${id}`);
    expect(init.method).toBe("DELETE");
    expect(headers.get("X-CSRF-Token")).toBe(csrf);
    expect(headers.has("X-Tenant-Id")).toBe(false);
    expect(init.body).toBeUndefined();
  });

  it("codifica el identificador como un solo segmento", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetcher);
    await deleteAcademicItem("section", "../members", "csrf");
    expect(fetcher.mock.calls[0][0]).toBe("/api/bff/tenant/academic/sections/..%2Fmembers");
  });

  it("muestra el detalle en español de un 409", () => {
    const detail = "No se puede eliminar el año escolar porque tiene secciones. Ciérrelo.";
    expect(
      describeAcademicDeletionProblem(409, { title: "AcademicYear.HasDependencies", detail }),
    ).toBe(detail);
  });

  it("nunca muestra el código técnico como mensaje", () => {
    for (const status of [403, 404, 500]) {
      const message = describeAcademicDeletionProblem(status, { title: "Section.HasDependencies" });
      expect(message).not.toContain("Section.");
      expect(message.length).toBeGreaterThan(0);
    }
  });

  it("redacta el diálogo según el tipo", () => {
    const year = academicDeletionCopy({ kind: "year", id: "1", label: "2026-2027" });
    expect(year.title).toBe("Eliminar año escolar 2026-2027");
    expect(year.success).toBe("Año escolar 2026-2027 eliminado");
    expect(academicDeletionCopy({ kind: "section", id: "2", label: "1.º A" }).success).toBe(
      "Sección 1.º A eliminada",
    );
    const subject = academicDeletionCopy({ kind: "subject", id: "3", label: "Arte" });
    expect(subject.title).toBe("Eliminar materia Arte");
    expect(subject.success).toBe("Materia Arte eliminada");
    expect(subject.description).toContain("Carga docente");
    expect(subject.confirm).toBe("Eliminar");
    const assignment = academicDeletionCopy({
      kind: "assignment",
      id: "4",
      label: "Arte de 1.º A a Ana",
    });
    expect(assignment.title).toBe("Retirar Arte de 1.º A a Ana");
    expect(assignment.confirm).toBe("Retirar");
    expect(assignment.success).toBe("Materia retirada: Arte de 1.º A a Ana");
  });
});
