import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { TechnicalTracksTable } from "./technical-tracks-table";

const rows = [
  {
    id: "t1",
    code: "INF",
    name: "Informática",
    capacity: null,
    isActive: true,
    plans: [
      { gradeLevelId: "g4", gradeLevelName: "4.º de Secundaria", subjectIds: ["a", "b"] },
      { gradeLevelId: "g5", gradeLevelName: "5.º de Secundaria", subjectIds: [] },
    ],
  },
];

const render = (canManage: boolean) =>
  renderToStaticMarkup(
    createElement(TechnicalTracksTable, {
      rows,
      canManage,
      onEdit: vi.fn(),
      onPlan: vi.fn(),
    }),
  );

describe("tabla de técnicas", () => {
  it("muestra código, cupo, estado y resumen del plan", () => {
    const html = render(true);
    expect(html).toContain("INF");
    expect(html).toContain("Sin límite");
    expect(html).toContain("Activa");
    expect(html).toContain("4.º: 2 módulos");
    expect(html).toContain("5.º: sin módulos");
  });

  it("solo ofrece acciones a quien puede gestionar", () => {
    expect(render(true)).toContain("Editar técnica Informática");
    expect(render(true)).toContain("Plan de Informática");
    const readOnly = render(false);
    expect(readOnly).not.toContain("Editar técnica");
    expect(readOnly).not.toContain("Plan de Informática");
  });
});

describe("ocupación por grado en la tabla", () => {
  const withOccupancy = [
    {
      ...rows[0]!,
      capacity: 45,
      plans: [
        { ...rows[0]!.plans[0]!, enrolledCount: 38 },
        { ...rows[0]!.plans[1]!, enrolledCount: 0 },
      ],
    },
    {
      ...rows[0]!,
      id: "t2",
      plans: [{ ...rows[0]!.plans[0]!, enrolledCount: 12 }],
    },
  ];
  const html = renderToStaticMarkup(
    createElement(TechnicalTracksTable, {
      rows: withOccupancy,
      canManage: false,
      onEdit: vi.fn(),
      onPlan: vi.fn(),
    }),
  );

  it("muestra ocupados sobre cupo, o inscritos si no hay límite", () => {
    expect(html).toContain("4.º: 38/45");
    expect(html).toContain("5.º: 0/45");
    expect(html).toContain("4.º: 12 inscritos");
  });

  it("sin año de trabajo no inventa ocupación", () => {
    expect(render(true)).not.toContain("inscritos");
    expect(render(true)).not.toMatch(/\d+\/\d+/);
  });
});
