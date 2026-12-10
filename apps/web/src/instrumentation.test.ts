import { afterEach, describe, expect, it, vi } from "vitest";
const validate = vi.hoisted(() => vi.fn());
vi.mock("./lib/config/deployment", () => ({ validateDeploymentConfiguration: validate }));
import { register } from "./instrumentation";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});
describe("validación al iniciar servidor", () => {
  it("valida antes de aceptar peticiones Node", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PHASE", "phase-production-server");
    await register();
    expect(validate).toHaveBeenCalledOnce();
  });
  it("no necesita secretos durante el build", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    await register();
    expect(validate).not.toHaveBeenCalled();
  });
  it("propaga configuración inválida en vez de iniciar", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PHASE", "phase-production-server");
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const exit = vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error("exit-1");
    });
    validate.mockImplementationOnce(() => {
      throw new Error("Configuración inválida");
    });
    await expect(register()).rejects.toThrow("exit-1");
    expect(exit).toHaveBeenCalledWith(1);
  });
});
