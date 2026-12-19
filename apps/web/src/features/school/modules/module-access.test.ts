import { describe, expect, it } from "vitest";
import type { ModuleAccess } from "@/features/subscriptions/schemas/subscription-schemas";
import { canReadModule, canWriteModule, isModuleHidden, moduleState } from "./module-access";

const access = (code: string, state: ModuleAccess["state"]): ModuleAccess => ({
  code,
  name: code,
  canRead: state !== "Disabled",
  canWrite: state === "Enabled",
  reason: null,
  state,
});

const modules = [
  access("students", "Enabled"),
  access("attendance", "Disabled"),
  access("grading", "ReadOnly"),
];

describe("module access", () => {
  it("hides a module the school did not contract", () => {
    expect(moduleState(modules, "attendance")).toBe("Disabled");
    expect(isModuleHidden(modules, "attendance")).toBe(true);
    expect(canReadModule(modules, "attendance")).toBe(false);
    expect(canWriteModule(modules, "attendance")).toBe(false);
  });

  it("keeps a read-only module visible but not editable", () => {
    expect(isModuleHidden(modules, "grading")).toBe(false);
    expect(canReadModule(modules, "grading")).toBe(true);
    expect(canWriteModule(modules, "grading")).toBe(false);
  });

  it("treats a module missing from the list as not contracted", () => {
    expect(isModuleHidden(modules, "reportcards")).toBe(true);
  });

  it("hides nothing when modules are unknown", () => {
    expect(moduleState(null, "attendance")).toBeNull();
    expect(isModuleHidden(undefined, "attendance")).toBe(false);
    expect(canReadModule(null, "attendance")).toBe(false);
  });

  it("derives the state from read and write flags when the API sends no state", () => {
    const legacy: ModuleAccess[] = [
      { code: "students", name: "", canRead: true, canWrite: true, reason: null },
      { code: "grading", name: "", canRead: true, canWrite: false, reason: null },
      { code: "attendance", name: "", canRead: false, canWrite: false, reason: null },
    ];
    expect(moduleState(legacy, "students")).toBe("Enabled");
    expect(moduleState(legacy, "grading")).toBe("ReadOnly");
    expect(moduleState(legacy, "attendance")).toBe("Disabled");
  });
});
