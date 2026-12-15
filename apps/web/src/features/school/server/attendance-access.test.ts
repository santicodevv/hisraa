import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAttendanceAccess } from "./attendance-access";

const mocks = vi.hoisted(() => ({ capabilities: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./school-context", () => ({ getSchoolCapabilities: mocks.capabilities }));

const READ = "institution.attendance.read";
const RECORD = "institution.attendance.record";
const caps = (canRead: boolean, canWrite: boolean) => ({
  ok: true,
  data: { modules: [{ code: "attendance", canRead, canWrite }] },
});

describe("acceso a asistencia dentro del curso", () => {
  beforeEach(() => vi.clearAllMocks());
  it("sin permiso de lectura no consulta capacidades", async () => {
    expect(await getAttendanceAccess(["institution.academic.read"])).toEqual({
      canRead: false,
      canRecord: false,
    });
    expect(mocks.capabilities).not.toHaveBeenCalled();
  });
  it("exige la capacidad de lectura del módulo", async () => {
    mocks.capabilities.mockResolvedValue(caps(false, false));
    expect(await getAttendanceAccess([READ, RECORD])).toEqual({
      canRead: false,
      canRecord: false,
    });
  });
  it("registra solo con permiso y capacidad de escritura", async () => {
    mocks.capabilities.mockResolvedValue(caps(true, true));
    expect(await getAttendanceAccess([READ, RECORD])).toEqual({ canRead: true, canRecord: true });
    expect(await getAttendanceAccess([READ])).toEqual({ canRead: true, canRecord: false });
    mocks.capabilities.mockResolvedValue(caps(true, false));
    expect(await getAttendanceAccess([READ, RECORD])).toEqual({ canRead: true, canRecord: false });
  });
  it("ante capacidades desconocidas deniega", async () => {
    mocks.capabilities.mockResolvedValue({ ok: false, problem: { title: "x", status: 503 } });
    expect(await getAttendanceAccess([READ, RECORD])).toEqual({
      canRead: false,
      canRecord: false,
    });
  });
});
