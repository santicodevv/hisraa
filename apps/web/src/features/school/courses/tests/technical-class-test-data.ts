import type { TechnicalClassDetailDto, TechnicalClassDto } from "../schemas/technical-class";

export const technicalClass = (over: Partial<TechnicalClassDto> = {}): TechnicalClassDto => ({
  teacherAssignmentId: "t9",
  technicalGroupId: "tg1",
  subjectId: "m9",
  subjectName: "Redes I",
  technicalTrackName: "Informática",
  gradeLevelName: "4.º de Secundaria",
  academicYearId: "y",
  academicYearCode: "2026-2027",
  isClosed: false,
  studentCount: 2,
  sectionCodes: ["A", "C"],
  ...over,
});

export const technicalDetail = (): TechnicalClassDetailDto => ({
  class: technicalClass(),
  sections: [
    { sectionId: "sa", sectionCode: "A" },
    { sectionId: "sc", sectionCode: "C" },
  ],
  students: [
    {
      enrollmentId: "e1",
      studentId: "st1",
      studentCode: "A-1",
      studentFullName: "Ana Pérez",
      sectionCode: "A",
    },
    {
      enrollmentId: "e2",
      studentId: "st2",
      studentCode: "C-1",
      studentFullName: "Carlos Díaz",
      sectionCode: "C",
    },
  ],
});
