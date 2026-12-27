import { technicalGroupTitle } from "../../academic/schemas/teacher-load";
import type { TeacherAttendanceCourseDto } from "../../attendance/schemas/attendance-types";
import {
  COURSES_HREF,
  normalizeSearch,
  type CourseDetailDto,
  type CourseStudentDto,
} from "./course-schemas";

/** Clase técnica propia: un módulo con los estudiantes de su técnica y grado, de varias secciones. */
export interface TechnicalClassDto {
  teacherAssignmentId: string;
  technicalGroupId: string;
  subjectId: string;
  subjectName: string;
  technicalTrackName: string;
  gradeLevelName: string;
  academicYearId: string;
  academicYearCode: string;
  isClosed: boolean;
  studentCount: number;
  sectionCodes: string[];
}

export interface TechnicalClassStudentDto {
  enrollmentId: string;
  studentId: string;
  studentCode: string;
  studentFullName: string;
  sectionCode: string;
}

export interface TechnicalClassDetailDto {
  class: TechnicalClassDto;
  students: TechnicalClassStudentDto[];
  /** Secciones de donde vienen los estudiantes, también con el año cerrado: las recuperaciones van por sección. */
  sections: { sectionId: string; sectionCode: string }[];
}

export function technicalClassHref(teacherAssignmentId: string) {
  return `${COURSES_HREF}/technical/${encodeURIComponent(teacherAssignmentId)}`;
}

/** «Informática 4.º», igual que en la carga docente. */
export function technicalClassTitle(
  item: Pick<TechnicalClassDto, "technicalTrackName" | "gradeLevelName">,
) {
  return technicalGroupTitle(item);
}

/** «Sección A», «Secciones A y C», «Secciones A, B y C»; vacío si aún no hay estudiantes. */
export function technicalSectionsLabel(codes: readonly string[]) {
  if (codes.length === 0) return "";
  if (codes.length === 1) return `Sección ${codes[0]}`;
  return `Secciones ${codes.slice(0, -1).join(", ")} y ${codes[codes.length - 1]}`;
}

export function filterTechnicalClasses(items: readonly TechnicalClassDto[], query: string) {
  const search = normalizeSearch(query);
  return items.filter((item) =>
    normalizeSearch(`${item.subjectName} ${technicalClassTitle(item)}`).includes(search),
  );
}

/** El detalle comparte pestañas, búsqueda y paginación con el curso: solo cambia de dónde salen los datos. */
export function technicalClassRoster(
  detail: TechnicalClassDetailDto,
): Pick<CourseDetailDto, "students" | "subjects"> {
  return {
    students: detail.students.map((student): CourseStudentDto => ({
      ...student,
      status: "Active",
      admissionType: null,
      isRepeatingGrade: null,
    })),
    subjects: [
      {
        teacherAssignmentId: detail.class.teacherAssignmentId,
        subjectId: detail.class.subjectId,
        subjectName: detail.class.subjectName,
        teacherName: "",
        isMine: true,
      },
    ],
  };
}

export function technicalAttendanceCourse(item: TechnicalClassDto): TeacherAttendanceCourseDto {
  return {
    teacherAssignmentId: item.teacherAssignmentId,
    academicYearId: item.academicYearId,
    academicYearName: item.academicYearCode,
    isAcademicYearClosed: item.isClosed,
    sectionId: null,
    sectionLabel: technicalClassTitle(item),
    subjectId: item.subjectId,
    subjectName: item.subjectName,
    activeStudentCount: item.studentCount,
    recordedCount: 0,
  };
}
