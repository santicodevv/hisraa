import type {
  ReportCardDocumentDto,
  ReportCardPeriodStatusDto,
  ReportCardSectionWorkspaceDto,
} from "../schemas/report-card-schemas";

export const periodStatuses = (): ReportCardPeriodStatusDto[] => [
  { periodCode: "P1", status: "Ready", readyStudents: 2, pendingSubjects: [] },
  {
    periodCode: "P2",
    status: "Missing",
    readyStudents: 1,
    pendingSubjects: ["Matemática", "Redes I"],
  },
  { periodCode: "P3", status: "NotStarted", readyStudents: 0, pendingSubjects: ["Matemática"] },
  { periodCode: "P4", status: "NotStarted", readyStudents: 0, pendingSubjects: ["Matemática"] },
  { periodCode: "FINAL", status: "Missing", readyStudents: 0, pendingSubjects: ["Matemática"] },
];

export const sectionWorkspace = (
  over: Partial<ReportCardSectionWorkspaceDto> = {},
): ReportCardSectionWorkspaceDto => ({
  sectionId: "s1",
  sectionLabel: "4.º de Secundaria A",
  academicYearId: "y1",
  academicYearName: "2026-2027",
  yearClosed: false,
  tutorName: "Marta Gil",
  isTutor: false,
  canWriteObservations: false,
  minPassingScore: 70,
  blockedReason: null,
  periods: periodStatuses(),
  students: [
    {
      enrollmentId: "e1",
      studentCode: "A-1",
      studentFullName: "Ana Pérez",
      technicalTrackName: "Informática",
      readyPeriods: ["P1"],
      atRiskPeriods: ["P1"],
    },
    {
      enrollmentId: "e2",
      studentCode: "A-2",
      studentFullName: "Carlos Díaz",
      technicalTrackName: null,
      readyPeriods: ["P1", "P2"],
      atRiskPeriods: [],
    },
  ],
  ...over,
});

export const reportCardDocument = (
  over: Partial<ReportCardDocumentDto> = {},
): ReportCardDocumentDto => ({
  enrollmentId: "e1",
  periodCode: "P1",
  institutionName: "Colegio A",
  centerCode: "00123",
  address: "Santo Domingo",
  academicYearName: "2026-2027",
  sectionLabel: "4.º de Secundaria A",
  shiftLabel: "Matutina",
  studentFullName: "Ana Pérez",
  studentCode: "A-1",
  technicalTrackName: "Informática",
  tutorName: "Marta Gil",
  minPassingScore: 70,
  average: 74.5,
  issuedAtUtc: "2026-11-20T12:00:00Z",
  versionNumber: null,
  isOutdated: false,
  subjects: [
    {
      subjectName: "Matemática",
      p1: 60,
      p2: null,
      p3: null,
      p4: null,
      final: null,
      isPassing: false,
      recovery: null,
    },
  ],
  technicalSubjects: [
    {
      subjectName: "Redes I",
      p1: 89,
      p2: null,
      p3: null,
      p4: null,
      final: null,
      isPassing: true,
      recovery: null,
    },
  ],
  observation: "Buen avance.",
  canWriteObservation: false,
  ...over,
});
