import { describe, expect, it } from "vitest";
import { gradingWorkspace } from "../../grading/tests/grading-test-data";
import { nextPolicyVersion, supportsFourPeriodAverage } from "./policy-view";

describe("presentación de reglas de calificación", () => {
  it("sugiere la versión siguiente sin depender del orden ni de otros años", () => {
    const policy = gradingWorkspace().activePolicy!;
    const policies = [
      { ...policy, versionNumber: 2 },
      { ...policy, academicYearId: "other-year", versionNumber: 20 },
      { ...policy, versionNumber: 4 },
    ];
    expect(nextPolicyVersion(policies, "year")).toBe(5);
    expect(policies.map((item) => item.versionNumber)).toEqual([2, 20, 4]);
    expect(nextPolicyVersion(policies, "new-year")).toBe(1);
  });
  it("describe el promedio solo si la regla define los cuatro períodos", () => {
    const policy = gradingWorkspace().activePolicy!;
    expect(supportsFourPeriodAverage(policy)).toBe(true);
    expect(supportsFourPeriodAverage({ ...policy, enabledPeriods: ["P1"] })).toBe(false);
    expect(supportsFourPeriodAverage({ ...policy, rulesSpecificationJson: "{}" })).toBe(false);
    expect(supportsFourPeriodAverage({ ...policy, rulesSpecificationJson: "invalid" })).toBe(false);
  });
});
