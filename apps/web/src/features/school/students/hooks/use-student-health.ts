"use client";
import { useCallback, useEffect, useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { usePanelExitRegistration } from "../../hooks/use-school-panel-motion";
import { fetchStudentHealthProfile, upsertStudentHealthProfile } from "../api/students-api";
import {
  studentHealthProfileSchema,
  type StudentHealthProfileFormValues,
} from "../schemas/students-schemas";
import type { ProblemDetails, StudentHealthProfileDto } from "@/lib/api/types";

interface UseStudentHealthParams {
  studentId: string | null;
  csrfToken: string;
  canRead: boolean;
  canManage: boolean;
}

const emptyValues: StudentHealthProfileFormValues = {
  bloodType: "",
  insuranceProvider: "",
  insurancePolicyNumber: "",
  allergies: "",
  medicalConditions: "",
  specialEducationalNeeds: "",
  emergencyContactName: "",
  emergencyContactRelationship: "",
  emergencyContactPhone: "",
};

function toFormValues(profile: StudentHealthProfileDto | null): StudentHealthProfileFormValues {
  if (!profile) return emptyValues;
  return {
    bloodType: profile.bloodType ?? "",
    insuranceProvider: profile.insuranceProvider ?? "",
    insurancePolicyNumber: profile.insurancePolicyNumber ?? "",
    allergies: profile.allergies ?? "",
    medicalConditions: profile.medicalConditions ?? "",
    specialEducationalNeeds: profile.specialEducationalNeeds ?? "",
    emergencyContactName: profile.emergencyContactName ?? "",
    emergencyContactRelationship: profile.emergencyContactRelationship ?? "",
    emergencyContactPhone: profile.emergencyContactPhone ?? "",
  };
}

export function useStudentHealth({
  studentId,
  csrfToken,
  canRead,
  canManage,
}: UseStudentHealthParams) {
  const { register: registerPanelExit, waitForExit: animatePanelExit } = usePanelExitRegistration();
  const [profile, setProfile] = useState<StudentHealthProfileDto | null>(null);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    title: string;
    detail?: string;
    status?: number;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  useSchoolFeedback(feedback);

  const form = useForm<StudentHealthProfileFormValues>({
    resolver: zodResolver(studentHealthProfileSchema),
    defaultValues: emptyValues,
  });

  const [loadedStudentId, setLoadedStudentId] = useState<string | null>(null);
  const loading = Boolean(studentId && canRead && loadedStudentId !== studentId);

  const load = useCallback(async () => {
    if (!studentId || !canRead) return;
    const result = await fetchStudentHealthProfile(studentId);
    setLoadedStudentId(studentId);
    if (result.ok) {
      setProfile(result.data);
      setProblem(null);
    } else if (result.status === 404) {
      setProfile(null);
      setProblem(null);
    } else {
      setProblem({ ...result.problem, status: result.status });
    }
  }, [studentId, canRead]);

  useEffect(() => {
    if (!studentId || !canRead) return;
    let cancelled = false;
    fetchStudentHealthProfile(studentId).then((result) => {
      if (cancelled) return;
      setLoadedStudentId(studentId);
      if (result.ok) {
        setProfile(result.data);
        setProblem(null);
      } else if (result.status === 404) {
        setProfile(null);
        setProblem(null);
      } else {
        setProblem({ ...result.problem, status: result.status });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [studentId, canRead]);

  const openPanel = useCallback(() => {
    if (!canManage || isPending) return;
    setFeedback(null);
    form.reset(toFormValues(profile));
    setPanelOpen(true);
  }, [canManage, form, isPending, profile]);

  const closePanel = useCallback(() => {
    if (!isPending) setPanelOpen(false);
  }, [isPending]);

  const submit = form.handleSubmit((values) => {
    if (!studentId || !canManage) return;
    setFeedback(null);
    startTransition(async () => {
      const result = await upsertStudentHealthProfile(
        studentId,
        {
          bloodType: values.bloodType || null,
          insuranceProvider: values.insuranceProvider || null,
          insurancePolicyNumber: values.insurancePolicyNumber || null,
          allergies: values.allergies || null,
          medicalConditions: values.medicalConditions || null,
          specialEducationalNeeds: values.specialEducationalNeeds || null,
          emergencyContactName: values.emergencyContactName || null,
          emergencyContactRelationship: values.emergencyContactRelationship || null,
          emergencyContactPhone: values.emergencyContactPhone || null,
        },
        csrfToken,
      );
      if (!result.ok) {
        setFeedback({
          tone: "error",
          title: result.problem.title,
          detail: result.problem.detail,
          status: result.status,
        });
        return;
      }
      setProfile(result.data);
      if (!(await animatePanelExit())) return;
      setPanelOpen(false);
      setFeedback({
        tone: "success",
        title: "Perfil de salud y emergencia actualizado",
      });
    });
  });

  return {
    profile,
    loading,
    problem,
    canManage,
    panelOpen,
    openPanel,
    closePanel,
    registerPanelExit,
    form,
    submit,
    isPending,
    reload: load,
  };
}

export type StudentHealthState = ReturnType<typeof useStudentHealth>;
