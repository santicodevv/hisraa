"use client";
import { useEffect, useRef, useState, type BaseSyntheticEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { usePanelExitRegistration } from "../../hooks/use-school-panel-motion";
import { assignSectionTutor, getSectionTutor } from "../api/academic-api";
import {
  assignSectionTutorSchema,
  type AssignSectionTutorValues,
  type SectionTutorDto,
} from "../schemas/section-tutor";
import type { ProblemDetails, SchoolSectionDto } from "@/lib/api/types";

export type SectionTutorEntry = {
  tutor: SectionTutorDto | null;
  status: "loading" | "ready" | "error";
};
export function useSectionTutor(csrfToken: string, sectionIds = "", refreshKey?: object) {
  const [tutors, setTutors] = useState<Record<string, SectionTutorEntry>>({});
  const requests = useRef<Record<string, number>>({});
  const [section, setSection] = useState<SchoolSectionDto | null>(null);
  const [currentTutor, setCurrentTutor] = useState<SectionTutorDto | null>(null);
  const [loading, setLoading] = useState(false),
    [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success"; title: string } | null>(null);
  const version = useRef(0),
    inFlight = useRef(false);
  const { register, waitForExit } = usePanelExitRegistration();
  const form = useForm<AssignSectionTutorValues>({
    resolver: zodResolver(assignSectionTutorSchema),
    defaultValues: { teacherMembershipId: "" },
  });
  useSchoolFeedback(feedback);
  useEffect(() => {
    let cancelled = false;
    async function loadDirectory(id: string) {
      const request = (requests.current[id] ?? 0) + 1;
      requests.current[id] = request;
      setTutors((previous) => ({
        ...previous,
        [id]: { tutor: previous[id]?.tutor ?? null, status: "loading" },
      }));
      const result = await getSectionTutor(id);
      if (cancelled || requests.current[id] !== request) return;
      setTutors((previous) => ({
        ...previous,
        [id]: result.ok
          ? { tutor: result.data ?? null, status: "ready" }
          : { tutor: null, status: "error" },
      }));
    }
    for (const id of sectionIds.split(",").filter(Boolean)) void loadDirectory(id);
    return () => {
      cancelled = true;
    };
  }, [sectionIds, refreshKey]);
  async function open(selected: SchoolSectionDto) {
    if (inFlight.current) return;
    const request = ++version.current;
    setSection(selected);
    setCurrentTutor(null);
    setLoaded(false);
    setProblem(null);
    setLoading(true);
    form.reset({ teacherMembershipId: "" });
    const result = await getSectionTutor(selected.id);
    if (request !== version.current) return;
    setLoading(false);
    if (!result.ok) {
      setProblem({ ...result.problem, status: result.status });
      return;
    }
    setCurrentTutor(result.data ?? null);
    setLoaded(true);
    form.reset({ teacherMembershipId: result.data?.tutorMembershipId ?? "" });
  }
  const submit = (event?: BaseSyntheticEvent) =>
    form.handleSubmit(async ({ teacherMembershipId }) => {
      if (!section || loading || !loaded || inFlight.current) return;
      inFlight.current = true;
      setSaving(true);
      setProblem(null);
      setFeedback(null);
      try {
        const result = await assignSectionTutor(section.id, teacherMembershipId, csrfToken);
        if (!result.ok) {
          setProblem({ ...result.problem, status: result.status });
          return;
        }
        requests.current[section.id] = (requests.current[section.id] ?? 0) + 1;
        setTutors((previous) => ({
          ...previous,
          [section.id]: { tutor: result.data, status: "ready" },
        }));
        setCurrentTutor(result.data);
        if (!(await waitForExit())) return;
        setFeedback({ tone: "success", title: "Tutor de sección asignado" });
        setSection(null);
        form.reset();
      } finally {
        inFlight.current = false;
        setSaving(false);
      }
    })(event);
  return {
    section,
    currentTutor,
    tutors,
    loaded,
    loading,
    saving,
    problem,
    form,
    open,
    submit,
    registerExit: register,
    close: () => {
      if (!saving) {
        version.current++;
        setSection(null);
      }
    },
  };
}
export type SectionTutorState = ReturnType<typeof useSectionTutor>;
