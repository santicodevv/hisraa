import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchReinscriptionOverview,
  fetchReinscriptionRule,
  saveReinscriptions,
  savePendingExam,
  saveSubjectRecovery,
  updateReinscriptionRule,
} from "./reinscriptions-api";
import { toSaveReinscriptionsRequest } from "../schemas/reinscription-schemas";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stub() {
  const fetcher = vi
    .fn()
    .mockImplementation(async () => new Response(JSON.stringify({}), { status: 200 }));
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

describe("frontera BFF de reinscripciones", () => {
  const csrfToken = randomUUID();
  const source = randomUUID();
  const target = randomUUID();

  it("consulta la regla y la vista general sin CSRF", async () => {
    const fetcher = stub();
    await fetchReinscriptionRule();
    await fetchReinscriptionOverview(source, target);
    expect(fetcher.mock.calls[0]?.[0]).toBe("/api/bff/tenant/reinscriptions/rule");
    expect(fetcher.mock.calls[1]?.[0]).toBe(
      `/api/bff/tenant/reinscriptions?sourceAcademicYearId=${source}&targetAcademicYearId=${target}`,
    );
    expect(fetcher.mock.calls[1]?.[1]?.method).toBe("GET");
  });

  it("actualiza la regla con CSRF", async () => {
    const fetcher = stub();
    await updateReinscriptionRule(
      {
        allowPendingSubjects: true,
        maxPendingSubjects: 4,
        useSpecialEvaluation: true,
        technicalFailureRepeats: false,
      },
      csrfToken,
    );
    const call = fetcher.mock.calls[0];
    expect(call?.[0]).toBe("/api/bff/tenant/reinscriptions/rule");
    expect(call?.[1]?.method).toBe("PUT");
    expect(call?.[1]?.headers["X-CSRF-Token"]).toBe(csrfToken);
    expect(JSON.parse(call?.[1]?.body as string)).toEqual({
      allowPendingSubjects: true,
      maxPendingSubjects: 4,
      useSpecialEvaluation: true,
      technicalFailureRepeats: false,
    });
  });

  it("guarda decisiones con CSRF y sin tenantId", async () => {
    const fetcher = stub();
    const enrollmentId = randomUUID();
    await saveReinscriptions(
      toSaveReinscriptionsRequest(source, target, [
        { sourceEnrollmentId: enrollmentId, status: "NotReturning" },
      ]),
      csrfToken,
    );
    const call = fetcher.mock.calls[0];
    expect(call?.[0]).toBe("/api/bff/tenant/reinscriptions");
    expect(call?.[1]?.method).toBe("POST");
    expect(call?.[1]?.headers["X-CSRF-Token"]).toBe(csrfToken);
    const body = JSON.parse(call?.[1]?.body as string);
    expect(body).toEqual({
      sourceAcademicYearId: source,
      targetAcademicYearId: target,
      items: [{ sourceEnrollmentId: enrollmentId, status: "NotReturning" }],
    });
    expect(body).not.toHaveProperty("tenantId");
  });

  it("guarda la recuperación con PUT, CSRF y sin tenantId", async () => {
    const fetcher = stub();
    const payload = {
      sourceAcademicYearId: source,
      sourceEnrollmentId: randomUUID(),
      subjectId: randomUUID(),
      completiveScore: 65,
      extraordinaryScore: null,
    };
    await saveSubjectRecovery(payload, csrfToken);
    const call = fetcher.mock.calls[0];
    expect(call?.[0]).toBe("/api/bff/tenant/reinscriptions/recoveries");
    expect(call?.[1]?.method).toBe("PUT");
    expect(call?.[1]?.headers["X-CSRF-Token"]).toBe(csrfToken);
    const body = JSON.parse(call?.[1]?.body as string);
    expect(body).toEqual(payload);
    expect(body).not.toHaveProperty("tenantId");
  });

  it("guarda el examen pendiente con PUT, CSRF y sin tenantId", async () => {
    const fetcher = stub();
    const payload = { sourceEnrollmentId: randomUUID(), subjectId: randomUUID(), examScore: 81 };
    await savePendingExam(payload, csrfToken);
    const call = fetcher.mock.calls[0];
    expect(call?.[0]).toBe("/api/bff/tenant/reinscriptions/pending-exams");
    expect(call?.[1]?.method).toBe("PUT");
    expect(call?.[1]?.headers["X-CSRF-Token"]).toBe(csrfToken);
    const body = JSON.parse(call?.[1]?.body as string);
    expect(body).toEqual(payload);
    expect(body).not.toHaveProperty("tenantId");
  });
});
