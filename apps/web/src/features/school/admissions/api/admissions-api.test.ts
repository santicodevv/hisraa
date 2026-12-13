import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  acceptAdmission,
  createAdmission,
  fetchAdmissionDocumentRequirements,
  fetchAdmissions,
  rejectAdmission,
  updateAdmission,
} from "./admissions-api";
import { emptyAdmissionValues, toUpsertAdmissionRequest } from "../schemas/admission-schemas";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stub() {
  const fetcher = vi
    .fn()
    .mockImplementation(async () => new Response(JSON.stringify([]), { status: 200 }));
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

describe("frontera BFF de inscripciones", () => {
  const id = randomUUID();
  const csrfToken = randomUUID();
  const payload = toUpsertAdmissionRequest({
    ...emptyAdmissionValues(randomUUID()),
    requestedGradeLevelId: randomUUID(),
    firstName: "Ana",
    lastName: "Pérez",
    birthDate: "2016-05-15",
    guardianFullName: "María Pérez",
    guardianRelationship: "Madre",
    guardianEmail: "tutor@example.com",
  });

  it("lista con filtro opcional de estado y sin CSRF", async () => {
    const fetcher = stub();
    await fetchAdmissions();
    await fetchAdmissions("Pending");
    expect(fetcher.mock.calls[0]?.[0]).toBe("/api/bff/tenant/admissions");
    expect(fetcher.mock.calls[1]?.[0]).toBe("/api/bff/tenant/admissions?status=Pending");
    expect(fetcher.mock.calls[0]?.[1]?.method).toBe("GET");
  });

  it("consulta el catálogo de requisitos documentales", async () => {
    const fetcher = stub();
    await fetchAdmissionDocumentRequirements();
    expect(fetcher.mock.calls[0]?.[0]).toBe("/api/bff/tenant/students/document-requirements");
  });

  it("crea y edita con CSRF y cuerpo sin tenantId", async () => {
    const fetcher = stub();
    await createAdmission(payload, csrfToken);
    await updateAdmission(id, payload, csrfToken);
    const [create, update] = fetcher.mock.calls;
    expect(create?.[0]).toBe("/api/bff/tenant/admissions");
    expect(create?.[1]?.method).toBe("POST");
    expect(update?.[0]).toBe(`/api/bff/tenant/admissions/${id}`);
    expect(update?.[1]?.method).toBe("PUT");
    for (const call of [create, update]) {
      expect(call?.[1]?.headers["X-CSRF-Token"]).toBe(csrfToken);
      const body = JSON.parse(call?.[1]?.body as string);
      expect(body.firstName).toBe("Ana");
      expect(body).not.toHaveProperty("tenantId");
    }
  });

  it("acepta y rechaza con el cuerpo esperado", async () => {
    const fetcher = stub();
    await acceptAdmission(id, "EST-2026-001", csrfToken);
    await rejectAdmission(id, "Sin cupos", csrfToken);
    const [accept, reject] = fetcher.mock.calls;
    expect(accept?.[0]).toBe(`/api/bff/tenant/admissions/${id}/accept`);
    expect(JSON.parse(accept?.[1]?.body as string)).toEqual({ studentCode: "EST-2026-001" });
    expect(reject?.[0]).toBe(`/api/bff/tenant/admissions/${id}/reject`);
    expect(JSON.parse(reject?.[1]?.body as string)).toEqual({ reason: "Sin cupos" });
    expect(accept?.[1]?.headers["X-CSRF-Token"]).toBe(csrfToken);
    expect(reject?.[1]?.method).toBe("POST");
  });
});
