import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useEvaluationPolicyForm, useEvaluationPolicyPanel } from "./use-evaluation-policy-form";
import type { EvaluationsState } from "./use-evaluations-workspace";
import { gradingWorkspace } from "../../grading/tests/grading-test-data";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  stateUpdates: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
}));

vi.mock("react", async (importOriginal) => {
  const original = await importOriginal<typeof import("react")>();
  return {
    ...original,
    useState: (initial: unknown) => {
      const [value, setValue] = original.useState(initial);
      return [
        value,
        (next: unknown) => {
          mocks.stateUpdates(next);
          setValue(next);
        },
      ];
    },
  };
});

function renderPanel(creating: boolean) {
  let result: ReturnType<typeof useEvaluationPolicyPanel> | undefined;
  function Harness() {
    result = useEvaluationPolicyPanel(creating);
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  if (!result) throw new Error("Falta el estado del panel.");
  return result;
}

const ACADEMIC_YEAR_ID = "11111111-1111-4111-8111-111111111111";

function renderPolicyForm(
  handleCreateEvaluationPolicy: EvaluationsState["handleCreateEvaluationPolicy"],
  onSuccess: () => void,
) {
  let result: ReturnType<typeof useEvaluationPolicyForm> | undefined;
  const workspace = {
    selectedAcademicYearId: ACADEMIC_YEAR_ID,
    gradingOverview: gradingWorkspace(),
    handleCreateEvaluationPolicy,
  } as unknown as EvaluationsState;

  function Harness() {
    result = useEvaluationPolicyForm(workspace, onSuccess);
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  if (!result) throw new Error("Falta el formulario de política.");
  return result;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("panel lateral de reglas de calificación", () => {
  it("abre y cierra el panel por estado local sin navegar cuando creating es false", () => {
    const panel = renderPanel(false);
    expect(panel.isOpen).toBe(false);

    panel.openPanel();
    expect(mocks.stateUpdates).toHaveBeenCalledWith(true);
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();

    panel.closePanel();
    expect(mocks.stateUpdates).toHaveBeenCalledWith(false);
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("inicia abierto y actualiza la URL con replace al cerrar cuando se entra por /settings/policies/new", () => {
    const panel = renderPanel(true);
    expect(panel.isOpen).toBe(true);

    panel.closePanel();
    expect(mocks.stateUpdates).toHaveBeenCalledWith(false);
    expect(mocks.replace).toHaveBeenCalledWith("/settings/policies");
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("ejecuta onSuccess al guardar sin disparar router.push", async () => {
    const handleCreate = vi.fn().mockResolvedValue(true);
    const onSuccess = vi.fn();
    const { form, submit } = renderPolicyForm(handleCreate, onSuccess);

    form.setValue("academicYearId", ACADEMIC_YEAR_ID);
    form.setValue("name", "Reglas 2026-2027");
    form.setValue("policyCode", "NOTAS-2026");
    form.setValue("minPassingScore", 70);
    form.setValue("versionNumber", 1);
    form.setValue("finalCalculation", "FourPeriodArithmeticMean");

    await submit();

    expect(handleCreate).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("mantiene el panel abierto si guardar las reglas falla", async () => {
    const handleCreate = vi.fn().mockResolvedValue(false);
    const onSuccess = vi.fn();
    const { form, submit } = renderPolicyForm(handleCreate, onSuccess);

    form.setValue("academicYearId", ACADEMIC_YEAR_ID);
    form.setValue("name", "Reglas 2026-2027");
    form.setValue("policyCode", "NOTAS-2026");
    form.setValue("minPassingScore", 70);
    form.setValue("versionNumber", 1);
    form.setValue("finalCalculation", "FourPeriodArithmeticMean");

    await submit();

    expect(handleCreate).toHaveBeenCalledTimes(1);
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
