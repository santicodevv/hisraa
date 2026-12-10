import { beforeEach, describe, expect, it, vi } from "vitest";
import { useFeedbackToast, type FeedbackToast } from "./use-feedback-toast";

const harness = vi.hoisted(() => ({
  effect: null as null | (() => void),
  ref: { current: null as string | null },
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock("react", () => ({
  useId: () => "notification-qa",
  useRef: () => harness.ref,
  useEffect: (effect: () => void) => {
    harness.effect = effect;
  },
}));
vi.mock("react-hot-toast", () => ({ default: { success: harness.success, error: harness.error } }));
function Render(feedback: FeedbackToast | null) {
  useFeedbackToast(feedback);
  harness.effect?.();
}
beforeEach(() => {
  vi.clearAllMocks();
  harness.ref.current = null;
  harness.effect = null;
});

describe("avisos únicos por resultado de operación", () => {
  it("muestra el mensaje de sección duplicada sin exponer el código técnico", () => {
    Render({
      tone: "error",
      title: "Section.DuplicateCode",
      detail: "Ya existe una sección A para este grado y año escolar.",
      status: 409,
    });
    expect(harness.error).toHaveBeenCalledExactlyOnceWith(
      "Ya existe una sección A para este grado y año escolar.",
      { id: "feedback-notification-qa" },
    );
    expect(harness.success).not.toHaveBeenCalled();
  });
  it("no repite un error en rerender ni al repetir el efecto de StrictMode", () => {
    const feedback: FeedbackToast = {
      tone: "error",
      title: "TeacherAssignment.Duplicate",
      detail: "Matemática ya tiene un docente asignado.",
      status: 409,
    };
    Render(feedback);
    harness.effect?.();
    Render({ ...feedback });
    expect(harness.error).toHaveBeenCalledTimes(1);
    expect(harness.error).toHaveBeenCalledWith(feedback.detail, { id: "feedback-notification-qa" });
  });
  it("vuelve a mostrar el mismo error cuando comienza una operación nueva", () => {
    const feedback: FeedbackToast = {
      tone: "error",
      title: "TeacherAssignment.Duplicate",
      status: 409,
    };
    Render(feedback);
    Render(null);
    Render(feedback);
    expect(harness.error).toHaveBeenCalledTimes(2);
  });
  it("conserva los avisos de éxito sin convertirlos en errores", () => {
    Render({ tone: "success", title: "Materia registrada" });
    expect(harness.success).toHaveBeenCalledWith("Materia registrada", {
      id: "feedback-notification-qa",
    });
    expect(harness.error).not.toHaveBeenCalled();
  });
});
