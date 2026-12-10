import type { EvaluationPolicyVersionDto } from "@/lib/api/types";

export function nextPolicyVersion(
  policies: readonly EvaluationPolicyVersionDto[],
  academicYearId: string,
) {
  return (
    Math.max(
      0,
      ...policies
        .filter((policy) => policy.academicYearId === academicYearId)
        .map((policy) => policy.versionNumber),
    ) + 1
  );
}

export function supportsFourPeriodAverage(policy: EvaluationPolicyVersionDto) {
  try {
    const rules: unknown = JSON.parse(policy.rulesSpecificationJson);
    return (
      typeof rules === "object" &&
      rules !== null &&
      "FinalCalculation" in rules &&
      rules.FinalCalculation === "FourPeriodArithmeticMean" &&
      policy.enabledPeriods.length === 4 &&
      ["P1", "P2", "P3", "P4"].every((period) => policy.enabledPeriods.includes(period))
    );
  } catch {
    return false;
  }
}
