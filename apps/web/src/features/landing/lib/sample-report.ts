/** Boletín de ejemplo de la página pública. No corresponde a ningún estudiante ni colegio. */
export const PASSING_SCORE = 70;
export const REPORT_STEPS = ["P1", "P2", "P3", "P4", "Final"] as const;
export const DEFAULT_EXAM_SCORE = 78;

export const SAMPLE_SUBJECTS = [
  { name: "Lengua Española", scores: [84, 86, 85, 89] },
  { name: "Matemática", scores: [62, 68, 64, 70] },
  { name: "Ciencias Sociales", scores: [88, 90, 87, 91] },
  { name: "Ciencias de la Naturaleza", scores: [78, 80, 83, 83] },
  { name: "Inglés", scores: [91, 93, 90, 94] },
  { name: "Educación Física", scores: [95, 96, 94, 99] },
] as const;

export const average = (scores: readonly number[]) =>
  scores.reduce((total, score) => total + score, 0) / scores.length;

/** Completiva: 50 % de la calificación final más 50 % de la prueba. */
export function completiveResult(finalScore: number, examScore: number) {
  const finalShare = finalScore / 2;
  const examShare = examScore / 2;
  const result = finalShare + examShare;
  return { finalShare, examShare, result, isPassing: result >= PASSING_SCORE };
}
