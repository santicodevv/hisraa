import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTeacherGrades, publishGradingPeriod, saveTeacherGrades } from "./grading-api";
import {
  approveFinalReview,
  getFinalReview,
  getTutoredSections,
  publishFinalReportCards,
} from "../../report-cards/api/final-review-api";
const mocks = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock("@/lib/api/bff-client", () => ({ bffFetch: mocks.fetch }));
beforeEach(() => vi.clearAllMocks());
describe("contratos BFF de publicación y revisión", () => {
  it("consulta la carga sin período: el servidor abre el primero sin publicar", async () => {
    await getTeacherGrades("own-assignment");
    expect(mocks.fetch).toHaveBeenLastCalledWith(
      "tenant/grading?teacherAssignmentId=own-assignment",
      {
        signal: undefined,
      },
    );
  });
  it("separa guardar borrador y publicar período", async () => {
    const body = {
      teacherAssignmentId: "assignment",
      sectionId: "section",
      subjectId: "subject",
      evaluationPolicyVersionId: "policy",
      periodCode: "P1",
      grades: [{ enrollmentId: "student", numericScore: 80 }],
    };
    await saveTeacherGrades(body, "csrf");
    expect(mocks.fetch).toHaveBeenLastCalledWith("tenant/grading/entries/batch", {
      method: "POST",
      body,
      csrfToken: "csrf",
    });
    await publishGradingPeriod("own/id", "P1", "policy", "csrf");
    expect(mocks.fetch).toHaveBeenLastCalledWith(
      "tenant/grading/courses/own%2Fid/periods/P1/publish",
      { method: "POST", body: { evaluationPolicyVersionId: "policy" }, csrfToken: "csrf" },
    );
  });
  it("la final usa sección y huella del servidor, con aprobación separada", async () => {
    await getTutoredSections();
    expect(mocks.fetch).toHaveBeenLastCalledWith("tenant/report-cards/tutored-sections", {
      signal: undefined,
    });
    await getFinalReview("section");
    expect(mocks.fetch).toHaveBeenLastCalledWith(
      "tenant/report-cards/final-review?sectionId=section",
      { signal: undefined },
    );
    await approveFinalReview("section", "fingerprint", "csrf");
    expect(mocks.fetch).toHaveBeenLastCalledWith("tenant/report-cards/final-review/approve", {
      method: "POST",
      body: { sectionId: "section", sourceFingerprint: "fingerprint" },
      csrfToken: "csrf",
    });
    await publishFinalReportCards("section", "fingerprint", "Rectificación autorizada", "csrf");
    expect(mocks.fetch).toHaveBeenLastCalledWith("tenant/report-cards/final/publish", {
      method: "POST",
      body: {
        sectionId: "section",
        sourceFingerprint: "fingerprint",
        correctionReason: "Rectificación autorizada",
      },
      csrfToken: "csrf",
    });
  });
});
