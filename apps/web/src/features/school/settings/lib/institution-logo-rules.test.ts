import { describe, expect, it } from "vitest";
import { validateInstitutionLogoSize } from "./institution-logo-rules";

describe("validateInstitutionLogoSize", () => {
  it.each([
    [512, 128],
    [256, 64],
    [600, 300],
    [1200, 200],
  ])("acepta un logo grande horizontal de %i × %i", (width, height) => {
    expect(validateInstitutionLogoSize("full", width, height)).toBeNull();
  });

  it.each([
    [500, 500, "horizontal"],
    [1400, 200, "horizontal"],
    [200, 40, "64 px"],
    [8000, 2000, "máximo"],
  ])("rechaza un logo grande de %i × %i", (width, height, reason) => {
    expect(validateInstitutionLogoSize("full", width, height)).toContain(reason);
  });

  it.each([
    [128, 128],
    [520, 500],
  ])("acepta un logo compacto cuadrado de %i × %i", (width, height) => {
    expect(validateInstitutionLogoSize("compact", width, height)).toBeNull();
  });

  it.each([
    [512, 128, "cuadrado"],
    [100, 100, "128 × 128"],
  ])("rechaza un logo compacto de %i × %i", (width, height, reason) => {
    expect(validateInstitutionLogoSize("compact", width, height)).toContain(reason);
  });
});
