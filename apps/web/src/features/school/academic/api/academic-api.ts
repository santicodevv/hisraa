import { bffFetch } from "@/lib/api/bff-client";
import type { SectionTutorDto } from "../schemas/section-tutor";
import type {
  AssignTechnicalTeacherRequest,
  GradePlanDto,
  TeacherLoadBoardDto,
  TechnicalLoadBoardDto,
} from "../schemas/teacher-load";
import type {
  AcademicPeriodDto,
  AcademicStructureOverviewDto,
  AcademicYearDto,
  ApiResult,
  AssignTeacherRequest,
  CreateAcademicYearRequest,
  CreateGradeLevelRequest,
  CreateSchoolSectionRequest,
  CreateSubjectRequest,
  GradeLevelDto,
  SchoolSectionDto,
  SubjectDto,
  TeacherAssignmentDto,
  TeacherAssignmentGroupPageDto,
  UpdateGradeLevelRequest,
  UpdateSchoolSectionRequest,
  UpdateSubjectRequest,
  UpsertAcademicPeriodItem,
} from "@/lib/api/types";

export async function fetchAcademicOverview(): Promise<ApiResult<AcademicStructureOverviewDto>> {
  return bffFetch<AcademicStructureOverviewDto>("tenant/academic/overview");
}

export async function createAcademicYear(
  payload: CreateAcademicYearRequest,
  csrfToken: string,
): Promise<ApiResult<AcademicYearDto>> {
  return bffFetch<AcademicYearDto>("tenant/academic/years", {
    method: "POST",
    body: payload,
    csrfToken,
  });
}

export async function closeAcademicYear(
  academicYearId: string,
  csrfToken: string,
): Promise<ApiResult<void>> {
  return bffFetch<void>(`tenant/academic/years/${encodeURIComponent(academicYearId)}/close`, {
    method: "POST",
    csrfToken,
  });
}

export async function reopenAcademicYear(
  academicYearId: string,
  csrfToken: string,
): Promise<ApiResult<void>> {
  return bffFetch<void>(`tenant/academic/years/${encodeURIComponent(academicYearId)}/reopen`, {
    method: "POST",
    csrfToken,
  });
}

export async function createGradeLevel(
  payload: CreateGradeLevelRequest,
  csrfToken: string,
): Promise<ApiResult<GradeLevelDto>> {
  return bffFetch<GradeLevelDto>("tenant/academic/grade-levels", {
    method: "POST",
    body: payload,
    csrfToken,
  });
}

export async function updateGradeLevel(
  gradeLevelId: string,
  payload: UpdateGradeLevelRequest,
  csrfToken: string,
): Promise<ApiResult<GradeLevelDto>> {
  return bffFetch<GradeLevelDto>(
    `tenant/academic/grade-levels/${encodeURIComponent(gradeLevelId)}`,
    {
      method: "PUT",
      body: payload,
      csrfToken,
    },
  );
}

export async function createSchoolSection(
  payload: CreateSchoolSectionRequest,
  csrfToken: string,
): Promise<ApiResult<SchoolSectionDto>> {
  return bffFetch<SchoolSectionDto>("tenant/academic/sections", {
    method: "POST",
    body: payload,
    csrfToken,
  });
}

export async function updateSchoolSection(
  sectionId: string,
  payload: UpdateSchoolSectionRequest,
  csrfToken: string,
): Promise<ApiResult<SchoolSectionDto>> {
  return bffFetch<SchoolSectionDto>(`tenant/academic/sections/${encodeURIComponent(sectionId)}`, {
    method: "PUT",
    body: payload,
    csrfToken,
  });
}

export async function createSubject(
  payload: CreateSubjectRequest,
  csrfToken: string,
): Promise<ApiResult<SubjectDto>> {
  return bffFetch<SubjectDto>("tenant/academic/subjects", {
    method: "POST",
    body: payload,
    csrfToken,
  });
}

export async function updateSubject(
  subjectId: string,
  payload: UpdateSubjectRequest,
  csrfToken: string,
): Promise<ApiResult<SubjectDto>> {
  return bffFetch<SubjectDto>(`tenant/academic/subjects/${encodeURIComponent(subjectId)}`, {
    method: "PUT",
    body: payload,
    csrfToken,
  });
}

export async function changeAssignmentTeacher(
  assignmentId: string,
  teacherMembershipId: string,
  csrfToken: string,
): Promise<ApiResult<void>> {
  return bffFetch<void>(
    `tenant/academic/teacher-assignments/${encodeURIComponent(assignmentId)}/teacher`,
    { method: "PUT", body: { teacherMembershipId }, csrfToken },
  );
}

export async function assignTeacher(
  payload: AssignTeacherRequest,
  csrfToken: string,
): Promise<ApiResult<TeacherAssignmentDto>> {
  return bffFetch<TeacherAssignmentDto>("tenant/academic/teacher-assignments", {
    method: "POST",
    body: payload,
    csrfToken,
  });
}

export type TeacherAssignmentGroupQuery = {
  academicYearId?: string;
  search?: string;
  page: number;
  pageSize: number;
};

function teacherAssignmentParams(query: TeacherAssignmentGroupQuery) {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.academicYearId) params.set("academicYearId", query.academicYearId);
  const search = query.search?.trim();
  if (search) params.set("search", search);
  return params;
}

export async function fetchTeacherAssignmentGroups(
  query: TeacherAssignmentGroupQuery,
  signal?: AbortSignal,
): Promise<ApiResult<TeacherAssignmentGroupPageDto>> {
  return bffFetch<TeacherAssignmentGroupPageDto>(
    `tenant/academic/teacher-assignments/by-teacher?${teacherAssignmentParams(query)}`,
    { signal },
  );
}

export const getSectionTutor = (sectionId: string) =>
  bffFetch<SectionTutorDto | null>(
    `tenant/academic/sections/${encodeURIComponent(sectionId)}/tutor`,
  );
export const assignSectionTutor = (
  sectionId: string,
  teacherMembershipId: string,
  csrfToken: string,
) =>
  bffFetch<SectionTutorDto>(`tenant/academic/sections/${encodeURIComponent(sectionId)}/tutor`, {
    method: "PUT",
    body: { teacherMembershipId },
    csrfToken,
  });

export async function listAcademicPeriods(yearId: string): Promise<ApiResult<AcademicPeriodDto[]>> {
  return bffFetch<AcademicPeriodDto[]>(
    `tenant/academic/years/${encodeURIComponent(yearId)}/periods`,
  );
}

export async function upsertAcademicPeriods(
  yearId: string,
  periods: UpsertAcademicPeriodItem[],
  csrfToken: string,
): Promise<ApiResult<AcademicPeriodDto[]>> {
  return bffFetch<AcademicPeriodDto[]>(
    `tenant/academic/years/${encodeURIComponent(yearId)}/periods`,
    {
      method: "PUT",
      body: { periods },
      csrfToken,
    },
  );
}

const academicDeletePaths = {
  year: "years",
  grade: "grade-levels",
  section: "sections",
  subject: "subjects",
  assignment: "teacher-assignments",
} as const;

export async function deleteAcademicItem(
  kind: keyof typeof academicDeletePaths,
  id: string,
  csrfToken: string,
): Promise<ApiResult<void>> {
  return bffFetch<void>(`tenant/academic/${academicDeletePaths[kind]}/${encodeURIComponent(id)}`, {
    method: "DELETE",
    csrfToken,
  });
}

export interface PrepareNextYearRequest {
  code?: string | null;
  name?: string | null;
  startDate?: string | null;
  endDate?: string | null;
}

export interface PrepareNextYearResultDto {
  nextYearId: string;
  nextYearCode: string;
  yearCreated: boolean;
  sectionsCreated: number;
  sectionsSkipped: number;
}

/** Prepara el año siguiente: lo crea cerrado si falta y copia los cursos vacíos. */
export async function prepareNextAcademicYear(
  academicYearId: string,
  payload: PrepareNextYearRequest,
  csrfToken: string,
): Promise<ApiResult<PrepareNextYearResultDto>> {
  return bffFetch<PrepareNextYearResultDto>(
    `tenant/academic/years/${encodeURIComponent(academicYearId)}/prepare-next`,
    { method: "POST", body: payload, csrfToken },
  );
}

export const fetchTeacherLoadBoard = (query: string, signal?: AbortSignal) =>
  bffFetch<TeacherLoadBoardDto>(`tenant/academic/teacher-load?${query}`, { signal });

export const fetchTechnicalLoadBoard = (query: string, signal?: AbortSignal) =>
  bffFetch<TechnicalLoadBoardDto>(`tenant/technical-tracks/teacher-load?${query}`, { signal });

/** Cambiar o retirar al docente de un módulo técnico usa las mismas rutas que una materia general. */
export const assignTechnicalTeacher = (payload: AssignTechnicalTeacherRequest, csrfToken: string) =>
  bffFetch<TeacherAssignmentDto>("tenant/technical-tracks/teacher-assignments", {
    method: "POST",
    body: payload,
    csrfToken,
  });

export const updateGradePlan = (gradeLevelId: string, subjectIds: string[], csrfToken: string) =>
  bffFetch<GradePlanDto>(
    `tenant/academic/grade-levels/${encodeURIComponent(gradeLevelId)}/subjects`,
    { method: "PUT", body: { subjectIds }, csrfToken },
  );
