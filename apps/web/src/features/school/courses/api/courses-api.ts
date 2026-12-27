/** Rutas del backend para cursos. Las lecturas se hacen en el servidor (serverApiFetch). */
export function courseListPath(academicYearId?: string | null) {
  const query = academicYearId ? `?${new URLSearchParams({ academicYearId })}` : "";
  return `/api/tenant/courses${query}`;
}

export function technicalClassPath(teacherAssignmentId: string) {
  return `/api/tenant/courses/technical-classes/${encodeURIComponent(teacherAssignmentId)}`;
}

export function courseDetailPath(sectionId: string) {
  return `/api/tenant/courses/${encodeURIComponent(sectionId)}`;
}
