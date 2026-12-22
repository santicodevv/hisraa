import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { describePromotionSettings } from "../reinscriptions/schemas/reinscription-schemas";
import { planSelectableSubjects } from "../academic/schemas/teacher-load";
import { isModuleHidden } from "./module-access";
import {
  TechnicalModuleProvider,
  useTechnicalHidden,
  useTechnicalWritable,
} from "./technical-module-context";

function Probe() {
  return <span>{useTechnicalHidden() ? "oculto" : "visible"}</span>;
}

describe("módulo de técnicas oculto", () => {
  it("por defecto no oculta nada", () => {
    expect(renderToStaticMarkup(<Probe />)).toContain("visible");
  });

  it("el proveedor propaga que el colegio no contrató el módulo", () => {
    const html = renderToStaticMarkup(
      <TechnicalModuleProvider hidden>
        <Probe />
      </TechnicalModuleProvider>,
    );
    expect(html).toContain("oculto");
  });

  it("sin módulos conocidos (consulta fallida) no se oculta", () => {
    expect(isModuleHidden(null, "technical")).toBe(false);
    expect(isModuleHidden([], "technical")).toBe(true);
  });

  it("el plan del grado ofrece solo materias generales cuando el módulo existe", () => {
    const subjects = [
      { id: "g", isTechnical: false },
      { id: "t1", isTechnical: true },
      { id: "t2", isTechnical: true },
    ];
    expect(planSelectableSubjects(subjects, false, []).map((s) => s.id)).toEqual(["g"]);
    // Las técnicas que el plan ya tiene siguen visibles para poder quitarlas.
    expect(planSelectableSubjects(subjects, false, ["t2"]).map((s) => s.id)).toEqual(["g", "t2"]);
    expect(planSelectableSubjects(subjects, true, []).map((s) => s.id)).toEqual(["g", "t1", "t2"]);
  });

  it("la regla de materias técnicas no se menciona sin el módulo", () => {
    const rule = {
      allowPendingSubjects: true,
      maxPendingSubjects: 3,
      useSpecialEvaluation: false,
      technicalFailureRepeats: true,
    };
    expect(describePromotionSettings(rule)).toHaveLength(2);
    expect(describePromotionSettings(rule, { technicalHidden: true })).toHaveLength(1);
  });
});

function WritableProbe() {
  return <span>{useTechnicalWritable() ? "editable" : "solo lectura"}</span>;
}

describe("módulo de técnicas editable", () => {
  it("por defecto no permite editar", () => {
    expect(renderToStaticMarkup(<WritableProbe />)).toContain("solo lectura");
  });

  it("solo es editable con el módulo vigente", () => {
    const render = (hidden: boolean, writable: boolean) =>
      renderToStaticMarkup(
        <TechnicalModuleProvider hidden={hidden} writable={writable}>
          <WritableProbe />
        </TechnicalModuleProvider>,
      );
    expect(render(false, true)).toContain("editable");
    expect(render(false, false)).toContain("solo lectura");
    expect(render(true, true)).toContain("solo lectura");
  });
});
