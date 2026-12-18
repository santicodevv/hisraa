import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ReinscriptionsWorkspace } from "./reinscriptions-workspace";
import { carried, row, subject } from "../schemas/reinscription-schemas.test";
import type { ReinscriptionOverviewDto } from "../schemas/reinscription-schemas";
import type { AcademicYearDto } from "@/lib/api/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/students/reinscriptions",
}));

const years: AcademicYearDto[] = [
  {
    id: randomUUID(),
    code: "2025-2026",
    name: "Año 2025-2026",
    startDate: "2025-08-01",
    endDate: "2026-06-30",
    isClosed: true,
    sectionsCount: 1,
    createdAtUtc: "2025-01-01T00:00:00Z",
  },
  {
    id: randomUUID(),
    code: "2026-2027",
    name: "Año 2026-2027",
    startDate: "2026-08-01",
    endDate: "2027-06-30",
    isClosed: false,
    sectionsCount: 1,
    createdAtUtc: "2026-01-01T00:00:00Z",
  },
];

function overview(rows = [row()]): ReinscriptionOverviewDto {
  return {
    sourceAcademicYearId: years[0]!.id,
    targetAcademicYearId: years[1]!.id,
    minPassingScore: 70,
    rule: {
      allowPendingSubjects: true,
      maxPendingSubjects: 2,
      useSpecialEvaluation: false,
      technicalFailureRepeats: false,
      isDefault: true,
    },
    rows,
  };
}

function props() {
  return {
    initialOverview: overview(),
    requirements: [],
    academicYears: years,
    gradeLevels: [],
    initialProblem: null,
    csrfToken: randomUUID(),
    canRead: true,
    canManage: false,
    reinscriptionsAvailable: true,
  };
}

describe("estados del workspace de reinscripciones", () => {
  it("muestra encabezado, ciclo y tarjetas en modo lectura sin regla ni selección masiva", () => {
    const markup = renderToStaticMarkup(createElement(ReinscriptionsWorkspace, props()));
    expect(markup).toContain("Reinscripciones");
    expect(markup).toContain("Confirma quién regresa el próximo año");
    expect(markup).toContain("Año que termina");
    expect(markup).toContain("Año que empieza");
    expect(markup).toContain("Promovido");
    expect(markup).toContain("Sin decidir");
    expect(markup).toContain("Ana Pérez");
    expect(markup).not.toContain("Regla de promoción");
    expect(markup).not.toContain("Cambiar regla");
    expect(markup).not.toContain("Seleccionar todos");
    expect(markup).not.toContain("Reinscribir seleccionados");
    expect(markup).not.toContain("<dialog");
  });

  it("ofrece decisión directa y detalle con permiso de gestión sin checkboxes", () => {
    const markup = renderToStaticMarkup(
      createElement(ReinscriptionsWorkspace, { ...props(), canManage: true }),
    );
    expect(markup).toContain("Ver detalle de Ana Pérez");
    expect(markup).toContain("Decisión para Ana Pérez");
    expect(markup).not.toContain("Cambiar regla");
    expect(markup).not.toContain("Seleccionar a Ana Pérez");
  });

  it("muestra el estado vacío sin estudiantes", () => {
    const markup = renderToStaticMarkup(
      createElement(ReinscriptionsWorkspace, { ...props(), initialOverview: overview([]) }),
    );
    expect(markup).toContain("No hay estudiantes en el año que termina");
  });

  it("detalla materias reprobadas e incompletas", () => {
    const failing = row({
      failedSubjectsCount: 1,
      incompleteSubjectsCount: 1,
      computedResult: "PendingRecovery",
      subjects: [
        {
          subjectId: "s1",
          subjectName: "Matemática",
          finalScore: 55,
          publishedPeriods: 4,
          isFailed: true,
          completiveScore: 60,
          extraordinaryScore: null,
          recoveryStatus: "PendingExtraordinary",
          recoveryScore: 57.5,
          isTechnical: false,
        },
        {
          subjectId: "s2",
          subjectName: "Lengua",
          finalScore: null,
          publishedPeriods: 2,
          isFailed: false,
          completiveScore: null,
          extraordinaryScore: null,
          recoveryStatus: null,
          recoveryScore: null,
          isTechnical: false,
        },
      ],
    });
    const markup = renderToStaticMarkup(
      createElement(ReinscriptionsWorkspace, { ...props(), initialOverview: overview([failing]) }),
    );
    expect(markup).toContain("1 reprobada");
    expect(markup).toContain("Matemática");
    expect(markup).toContain("55.0");
    expect(markup).toContain("2 de 4 períodos");
    expect(markup).toContain("Pendiente");
    expect(markup).toContain("Extraordinaria pendiente");
    expect(markup).toContain("57.5");
  });

  it("no expone registro de recuperación en reinscripciones (pertenece a Cursos)", () => {
    const failing = row({
      failedSubjectsCount: 1,
      computedResult: "PendingRecovery",
      subjects: [subject()],
    });
    const manage = renderToStaticMarkup(
      createElement(ReinscriptionsWorkspace, {
        ...props(),
        canManage: true,
        initialOverview: overview([failing]),
      }),
    );
    expect(manage).not.toContain("Registrar recuperación");
  });

  it("distingue falta de permiso de lectura", () => {
    const markup = renderToStaticMarkup(
      createElement(ReinscriptionsWorkspace, { ...props(), canRead: false }),
    );
    expect(markup).toContain("Sin permiso para consultar reinscripciones");
    expect(markup).not.toContain("Año que termina");
  });

  it("muestra el fallo de carga con reintento", () => {
    const markup = renderToStaticMarkup(
      createElement(ReinscriptionsWorkspace, {
        ...props(),
        initialOverview: null,
        reinscriptionsAvailable: false,
        initialProblem: { title: "Error de consulta QA", status: 503 },
      }),
    );
    expect(markup).toContain("Reintentar");
    expect(markup).not.toContain("Error de consulta QA");
  });

  it("avisa cuando no hay años escolares", () => {
    const markup = renderToStaticMarkup(
      createElement(ReinscriptionsWorkspace, {
        ...props(),
        initialOverview: null,
        academicYears: [],
      }),
    );
    expect(markup).toContain("No hay años escolares disponibles");
  });

  it("avisa quién debe asignaturas y enlaza a Exámenes pendientes", () => {
    const debtor = row({ carriedSubjects: [carried(), carried({ subjectName: "Química" })] });
    const markup = renderToStaticMarkup(
      createElement(ReinscriptionsWorkspace, { ...props(), initialOverview: overview([debtor]) }),
    );
    expect(markup).toContain("1 estudiante debe asignaturas del año anterior");
    expect(markup).toContain('href="/academic/pending-exams"');
    expect(markup).not.toContain("Asignaturas pendientes");
    expect(markup).toContain("Debe 2");
  });

  it("detalla las asignaturas que arrastra un promovido con pendientes", () => {
    const withPending = row({
      computedResult: "PromotedWithPending",
      failedSubjectsCount: 1,
      subjects: [subject({ subjectName: "Biología", recoveryStatus: "Failed" })],
    });
    const markup = renderToStaticMarkup(
      createElement(ReinscriptionsWorkspace, {
        ...props(),
        initialOverview: overview([withPending]),
      }),
    );
    expect(markup).toContain("Promovido con pendientes");
    expect(markup).toContain("Pasaría debiendo: Biología");
  });
});
