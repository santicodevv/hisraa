import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FinalStudentReview } from "./final-student-review";
import { finalWorkspace } from "../tests/final-review-test-data";
import type { FinalReviewState } from "../hooks/use-final-review";

vi.mock("../../components/school-side-panel", () => ({
  SchoolSidePanel: ({ children }: { children: ReactNode }) =>
    createElement("aside", null, children),
}));

describe("resultado de la materia en revisión final", () => {
  it.each([
    [70, true, "Aprobado", "success", "A"],
    [68.75, false, "Reprobado", "destructive", "R"],
    [74, false, "Reprobado", "destructive", "R"],
  ] as const)(
    "muestra %s con el resultado de la política del servidor",
    (finalScore, isPassing, label, variant, letter) => {
      const workspace = finalWorkspace();
      workspace.students[0].subjects[0] = {
        ...workspace.students[0].subjects[0],
        finalScore,
        isPassing,
      };
      const html = renderToStaticMarkup(
        createElement(FinalStudentReview, {
          state: {
            canReview: true,
            student: workspace.students[0],
            workspace,
            snapshots: [],
            setStudentId: vi.fn(),
          } as unknown as FinalReviewState,
        }),
      );
      expect(html).toContain(`aria-label="${label}"`);
      expect(html).toContain(`data-variant="${variant}"`);
      expect(html).toContain(`>${letter}</span>`);
      expect(html).toContain(String(finalScore));
    },
  );
});
