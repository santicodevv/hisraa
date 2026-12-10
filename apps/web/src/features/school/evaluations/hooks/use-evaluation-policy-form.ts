"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  createEvaluationPolicySchema,
  type CreateEvaluationPolicyFormValues,
} from "../schemas/evaluations-schemas";
import type { EvaluationsState } from "./use-evaluations-workspace";
import { nextPolicyVersion } from "../schemas/policy-view";

export function useEvaluationPolicyPanel(creating: boolean) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(creating);

  const openPanel = useCallback(() => {
    setIsOpen(true);
  }, []);

  const closePanel = useCallback(() => {
    setIsOpen(false);
    if (creating) {
      router.replace("/settings/policies");
    }
  }, [creating, router]);

  return {
    isOpen,
    openPanel,
    closePanel,
  };
}

export function useEvaluationPolicyForm(state: EvaluationsState, onSuccess: () => void) {
  const form = useForm<CreateEvaluationPolicyFormValues>({
    resolver: zodResolver(createEvaluationPolicySchema),
    defaultValues: {
      academicYearId: state.selectedAcademicYearId,
      policyCode: "",
      versionNumber: nextPolicyVersion(
        state.gradingOverview.policies,
        state.selectedAcademicYearId,
      ),
      name: "",
      minPassingScore: 70,
      notes: "",
      isValidatedWithPilotSchool: false,
    },
  });

  const submit = form.handleSubmit(async (values) => {
    if (await state.handleCreateEvaluationPolicy(values)) {
      onSuccess();
    }
  });

  const academicYearField = form.register("academicYearId", {
    onChange: (event: { target: { value: string } }) => {
      form.setValue(
        "versionNumber",
        nextPolicyVersion(state.gradingOverview.policies, event.target.value),
      );
    },
  });

  return { form, submit, academicYearField };
}
