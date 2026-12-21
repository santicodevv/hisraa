"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { ProblemDetails } from "@/lib/api/types";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { createTechnicalTrack, updateTechnicalTrack } from "../api/technical-tracks-api";
import {
  EMPTY_TECHNICAL_TRACK_FORM,
  localizeTechnicalProblem,
  technicalTrackFormSchema,
  toTrackRequest,
  trackToFormValues,
  type TechnicalTrackDto,
  type TechnicalTrackFormValues,
} from "../schemas/technical-track-schemas";

export type TechnicalTrackFormTarget =
  { kind: "create" } | { kind: "edit"; track: TechnicalTrackDto };

/** Diálogo de alta y edición de una técnica (0% JSX). */
export function useTechnicalTrackForm(csrfToken: string, onSaved: () => void) {
  const [target, setTarget] = useState<TechnicalTrackFormTarget | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success"; title: string } | null>(null);
  useSchoolFeedback(feedback);
  const form = useForm<TechnicalTrackFormValues>({
    resolver: zodResolver(technicalTrackFormSchema),
    defaultValues: EMPTY_TECHNICAL_TRACK_FORM,
  });

  function openCreate() {
    form.reset(EMPTY_TECHNICAL_TRACK_FORM);
    setProblem(null);
    setTarget({ kind: "create" });
  }
  function openEdit(track: TechnicalTrackDto) {
    form.reset(trackToFormValues(track));
    setProblem(null);
    setTarget({ kind: "edit", track });
  }
  function close() {
    if (busy) return;
    setTarget(null);
  }

  const submit = form.handleSubmit(async (values) => {
    if (!target || busy) return;
    setBusy(true);
    setProblem(null);
    const payload = toTrackRequest(values);
    const result =
      target.kind === "edit"
        ? await updateTechnicalTrack(target.track.id, payload, csrfToken)
        : await createTechnicalTrack(payload, csrfToken);
    setBusy(false);
    if (!result.ok) {
      setProblem(localizeTechnicalProblem({ ...result.problem, status: result.status }));
      return;
    }
    setFeedback({
      tone: "success",
      title:
        target.kind === "edit"
          ? `Técnica ${result.data.code} actualizada`
          : `Técnica ${result.data.code} creada`,
    });
    setTarget(null);
    onSaved();
  });

  return { target, form, busy, problem, openCreate, openEdit, close, submit };
}
export type TechnicalTrackFormState = ReturnType<typeof useTechnicalTrackForm>;
