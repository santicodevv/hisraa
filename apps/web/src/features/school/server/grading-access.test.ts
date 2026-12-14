import { beforeEach, describe, expect, it, vi } from "vitest";
import { getGradingAccess } from "./grading-access";

const mocks = vi.hoisted(() => ({ capabilities: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./school-context", () => ({ getSchoolCapabilities: mocks.capabilities }));

const READ = "institution.grading.read";
const caps = (canRead: boolean) => ({
  ok: true,
  data: { modules: [{ code: "grading", canRead }] },
});

describe("acceso a calificaciones dentro del curso", () => {
  beforeEach(() => vi.clearAllMocks());
  it("sin permiso de lectura no consulta capacidades", async () => {
    expect(await getGradingAccess(["institution.academic.read"])).toBe(false);
    expect(mocks.capabilities).not.toHaveBeenCalled();
  });
  it("exige la capacidad de lectura del módulo", async () => {
    mocks.capabilities.mockResolvedValue(caps(false));
    expect(await getGradingAccess([READ])).toBe(false);
    mocks.capabilities.mockResolvedValue(caps(true));
    expect(await getGradingAccess([READ])).toBe(true);
  });
  it("ante capacidades desconocidas deniega", async () => {
    mocks.capabilities.mockResolvedValue({ ok: false, problem: { title: "x", status: 503 } });
    expect(await getGradingAccess([READ])).toBe(false);
  });
});
