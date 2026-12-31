"use client";

import { useState } from "react";
import {
  average,
  completiveResult,
  DEFAULT_EXAM_SCORE,
  PASSING_SCORE,
  REPORT_STEPS,
  SAMPLE_SUBJECTS,
} from "../lib/sample-report";

const FINAL_STEP = REPORT_STEPS.length - 1;

export function useReportDemo() {
  const [step, setStep] = useState(FINAL_STEP);
  const [examScore, setExamScore] = useState(DEFAULT_EXAM_SCORE);
  const rows = SAMPLE_SUBJECTS.map(({ name, scores }) => {
    const finalScore = average(scores);
    return { name, scores, finalScore, isPassing: finalScore >= PASSING_SCORE };
  });
  const failed = rows.find((row) => !row.isPassing)!;
  return {
    step,
    setStep,
    examScore,
    setExamScore,
    rows,
    failed,
    isFinal: step === FINAL_STEP,
    completive: completiveResult(failed.finalScore, examScore),
  };
}
