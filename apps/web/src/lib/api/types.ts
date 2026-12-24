export interface ProblemDetails {
  type?: string;
  title: string;
  status: number;
  detail?: string;
  traceId?: string;
  errors?: Record<string, string[]>;
}

export type InstitutionStatus = "Active" | "Suspended";

export type MembershipStatus = "Active" | "Revoked";

export interface MeMembershipSummaryDto {
  membershipId: string;
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  status: MembershipStatus;
}

export interface MeResponseDto {
  userId: string;
  displayName: string;
  email: string;
  platformRoles: string[];
  memberships: MeMembershipSummaryDto[];
}

export interface InstitutionDto {
  id: string;
  slug: string;
  name: string;
  status: InstitutionStatus;
  createdAt: string;
}

export interface CreateInstitutionRequest {
  slug: string;
  name: string;
}

export interface AssignAdministratorRequest {
  email: string;
}

export interface AssignAdministratorResponse {
  membershipId: string;
  userId?: string;
  email?: string;
  role?: string;
}

export type SupportAccessStatus = "Requested" | "Approved" | "Rejected" | "Revoked";
export type SupportGrantStatus = SupportAccessStatus;

export interface SupportAccessGrantDto {
  id: string;
  tenantId: string;
  requestedByUserId: string;
  reason: string;
  permissions: string[];
  durationMinutes: number;
  status: SupportAccessStatus;
  requestedAt: string;
  approvedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
}

export interface CreateSupportAccessRequest {
  tenantId: string;
  reason: string;
  permissions: string[];
  durationMinutes: number;
}

export type TenantAccessType = "Member" | "Support";

export interface TenantRoleSummaryDto {
  id: string;
  code: string;
  name: string;
}

export interface TenantContextDto {
  tenant: {
    id: string;
    slug: string;
    name: string;
    status: InstitutionStatus;
  };
  accessType: TenantAccessType;
  membershipId: string | null;
  roles: TenantRoleSummaryDto[];
  permissions: string[];
  supportAccessExpiresAt: string | null;
}

export interface MemberDto {
  membershipId: string;
  userId: string;
  displayName: string;
  email: string;
  status: MembershipStatus;
  roles: string[];
  roleIds: string[];
  createdAt: string;
}

export interface UpdateMemberRolesRequest {
  roleIds: string[];
}

export interface InstitutionStaffInvitationDto {
  id: string;
  tenantId: string;
  email: string;
  expiresAtUtc: string;
  acceptedAtUtc: string | null;
  revokedAtUtc: string | null;
  deliveryStatus: string;
  roleIds: string[];
}

export interface CreateInstitutionStaffInvitationRequest {
  email: string;
  roleIds: string[];
}

export interface RoleDto {
  id: string;
  code: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
  memberCount: number;
}

export interface PermissionDefinitionDto {
  code: string;
  name: string;
  description: string;
  module: string;
}

export interface CreateRoleRequest {
  name: string;
  description?: string;
  permissions: string[];
}

export interface UpdateRoleRequest {
  name: string;
  description?: string;
}

export interface InstitutionProfileDto {
  name: string;
  slug: string;
  contactEmail: string | null;
  phone: string | null;
  address: string | null;
  version: number;
  logoUrl?: string | null;
  compactLogoUrl?: string | null;
}

export type TenantSettingsProfileDto = InstitutionProfileDto;

export interface UpdateInstitutionProfileRequest {
  name: string;
  contactEmail: string | null;
  phone: string | null;
  address: string | null;
  version: number;
}

export type EducationalStage = "EarlyChildhood" | "Primary" | "Secondary";

export type GradeCycle = "FirstCycle" | "SecondCycle";

export type GradeModality = "General" | "Academic" | "TechnicalProfessional" | "Arts";

export type SchoolShift = "Morning" | "Afternoon" | "FullDay";

export interface AcademicYearDto {
  id: string;
  code: string;
  name: string;
  startDate: string;
  endDate: string;
  isClosed: boolean;
  sectionsCount: number;
  createdAtUtc: string;
}

export interface AcademicPeriodDto {
  id: string;
  academicYearId: string;
  code: string;
  name: string;
  startDate: string;
  endDate: string;
  sequenceOrder: number;
  isClosed: boolean;
}

export interface UpsertAcademicPeriodItem {
  code: string;
  name: string;
  startDate: string;
  endDate: string;
  sequenceOrder: number;
  isClosed: boolean;
}

export interface UpsertAcademicPeriodsRequest {
  periods: UpsertAcademicPeriodItem[];
}

export interface GradeLevelDto {
  id: string;
  stage: EducationalStage;
  officialGradeNumber: number;
  code: string;
  displayName: string;
  sectionsCount: number;
  createdAtUtc: string;
  cycle?: GradeCycle;
  modality?: GradeModality;
}

export interface SchoolSectionDto {
  id: string;
  academicYearId: string;
  academicYearCode: string;
  gradeLevelId: string;
  gradeLevelCode: string;
  gradeLevelName: string;
  code: string;
  shift: SchoolShift;
  capacity: number;
  assignedSubjectsCount: number;
  createdAtUtc: string;
}

export interface SubjectDto {
  id: string;
  code: string;
  name: string;
  isTechnical: boolean;
  assignedSectionsCount: number;
  createdAtUtc: string;
}

export interface TeacherAssignmentDto {
  id: string;
  academicYearId: string;
  academicYearCode: string;
  /** `null` en las clases técnicas: su clase es el grupo, no una sección. */
  sectionId: string | null;
  sectionCode: string | null;
  gradeLevelName: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  teacherMembershipId: string;
  teacherDisplayName: string;
  teacherEmail: string;
  createdAtUtc: string;
  technicalGroupId?: string | null;
  technicalTrackName?: string | null;
}

export interface TeacherAssignmentGroupDto {
  teacherMembershipId: string;
  teacherDisplayName: string;
  assignments: TeacherAssignmentDto[];
}

export interface TeacherAssignmentPageDto {
  items: TeacherAssignmentDto[];
  total: number;
  page: number;
  pageSize: number;
}

export interface TeacherAssignmentGroupPageDto {
  items: TeacherAssignmentGroupDto[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AcademicStructureOverviewDto {
  academicYears: AcademicYearDto[];
  gradeLevels: GradeLevelDto[];
  sections: SchoolSectionDto[];
  subjects: SubjectDto[];
  teacherAssignments: TeacherAssignmentDto[];
}

export interface CreateAcademicYearRequest {
  code: string;
  name: string;
  startDate: string;
  endDate: string;
}

export interface CreateGradeLevelRequest {
  stage: EducationalStage;
  officialGradeNumber: number;
  code: string;
  displayName: string;
  cycle?: GradeCycle;
  modality?: GradeModality;
}

export interface UpdateGradeLevelRequest {
  stage: EducationalStage;
  officialGradeNumber: number;
  code: string;
  displayName: string;
  cycle: GradeCycle;
  modality: GradeModality;
}

export interface CreateSchoolSectionRequest {
  academicYearId: string;
  gradeLevelId: string;
  code: string;
  shift: SchoolShift;
  capacity: number;
}

export interface UpdateSchoolSectionRequest {
  code: string;
  shift: SchoolShift;
  capacity: number;
}

export interface CreateSubjectRequest {
  code: string;
  name: string;
  isTechnical?: boolean;
}

export interface UpdateSubjectRequest {
  code: string;
  name: string;
  isTechnical?: boolean;
}

export interface AssignTeacherRequest {
  sectionId: string;
  subjectId: string;
  teacherMembershipId: string;
}

export type EnrollmentStatus =
  "PreEnrolled" | "Admitted" | "Active" | "Promoted" | "Repeated" | "Transferred" | "Withdrawn";

export type EnrollmentAdmissionType = "NewAdmission" | "Returning" | "Transfer";

export type ScholarshipStatus = "None" | "Partial" | "Full";

export type BiologicalSex = "Unspecified" | "Female" | "Male";

export type DocumentSubmissionStatus = "Pending" | "Uploaded" | "Verified" | "Rejected" | "Waived";

export type StudentDocumentReviewDecision = "Verify" | "Reject" | "Waive";

export interface StudentGuardianSummaryDto {
  linkId: string;
  guardianId: string;
  fullName: string;
  email: string | null;
  phoneNumber: string | null;
  relationshipType: string;
  hasAcademicAccess: boolean;
  hasFinancialResponsibility: boolean;
  hasPickupAuthorization: boolean;
  nationalIdNumber?: string | null;
  secondaryPhoneNumber?: string | null;
  occupation?: string | null;
  workplace?: string | null;
}

export interface StudentEnrollmentSummaryDto {
  enrollmentId: string;
  academicYearId: string;
  academicYearCode: string;
  sectionId: string;
  sectionCode: string;
  gradeLevelCode: string;
  gradeLevelName: string;
  status: EnrollmentStatus;
  /** Solo con el módulo de técnicas: la técnica de la matrícula y si el grado la exige. */
  technicalTrackId?: string | null;
  technicalTrackName?: string | null;
  requiresTechnicalTrack?: boolean;
}

export interface StudentDto {
  id: string;
  studentCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  birthDate: string;
  sigerdExternalId: string | null;
  isActive: boolean;
  guardians: StudentGuardianSummaryDto[];
  latestEnrollment: StudentEnrollmentSummaryDto | null;
  createdAtUtc: string;
  sex?: BiologicalSex;
  nationality?: string;
  birthPlace?: string | null;
  nationalIdNumber?: string | null;
  birthCertificateReference?: string | null;
  province?: string | null;
  municipality?: string | null;
  sector?: string | null;
  streetAddress?: string | null;
}

export interface StudentHealthProfileDto {
  studentId: string;
  bloodType: string | null;
  insuranceProvider: string | null;
  insurancePolicyNumber: string | null;
  allergies: string | null;
  medicalConditions: string | null;
  specialEducationalNeeds: string | null;
  emergencyContactName: string | null;
  emergencyContactRelationship: string | null;
  emergencyContactPhone: string | null;
  updatedAtUtc: string | null;
}

export interface UpsertStudentHealthProfileRequest {
  bloodType?: string | null;
  insuranceProvider?: string | null;
  insurancePolicyNumber?: string | null;
  allergies?: string | null;
  medicalConditions?: string | null;
  specialEducationalNeeds?: string | null;
  emergencyContactName?: string | null;
  emergencyContactRelationship?: string | null;
  emergencyContactPhone?: string | null;
}

export interface StudentDocumentChecklistItemDto {
  requirementId: string;
  documentTypeCode: string;
  displayName: string;
  description: string | null;
  scope: string;
  isMandatory: boolean;
  submissionId: string | null;
  enrollmentId: string | null;
  storedFileId: string | null;
  originalFileName: string | null;
  contentType: string | null;
  sizeBytes: number | null;
  status: DocumentSubmissionStatus;
  revision: string | null;
  reviewedAtUtc: string | null;
  reviewNotes: string | null;
  expiresAtDate: string | null;
  updatedAtUtc: string | null;
}

export interface StudentDocumentChecklistDto {
  studentId: string;
  enrollmentId: string | null;
  mandatoryTotal: number;
  mandatoryCompleted: number;
  uploadedCount: number;
  verifiedCount: number;
  items: StudentDocumentChecklistItemDto[];
}

export interface ReviewStudentDocumentRequest {
  decision: StudentDocumentReviewDecision;
  notes?: string | null;
  enrollmentId?: string | null;
  expectedRevision?: string | null;
}

export interface GuardianDto {
  id: string;
  fullName: string;
  email: string | null;
  phoneNumber: string | null;
  userAccountId: string | null;
  linkedStudentsCount: number;
  createdAtUtc: string;
  nationalIdNumber?: string | null;
  secondaryPhoneNumber?: string | null;
  occupation?: string | null;
  workplace?: string | null;
}

export interface StudentDirectoryOverviewDto {
  students: StudentDto[];
  guardians: GuardianDto[];
}

export interface SectionCapacitySnapshotDto {
  sectionId: string;
  academicYearId: string;
  academicYearCode: string;
  isAcademicYearClosed: boolean;
  gradeLevelId: string;
  gradeLevelCode: string;
  gradeLevelName: string;
  /** Modalidad del grado; si el backend no la informa se deduce de las técnicas con plan. */
  gradeModality?: GradeModality;
  sectionCode: string;
  shift: SchoolShift;
  capacity: number;
  activeEnrollmentsCount: number;
  availableSeats: number;
}

export interface StudentEnrollmentDto {
  id: string;
  studentId: string;
  studentCode: string;
  studentFullName: string;
  sigerdExternalId: string | null;
  academicYearId: string;
  academicYearCode: string;
  sectionId: string;
  sectionCode: string;
  gradeLevelCode: string;
  gradeLevelName: string;
  shift: SchoolShift;
  status: EnrollmentStatus;
  enrolledAtUtc: string;
  admissionType?: EnrollmentAdmissionType;
  isRepeatingGrade?: boolean;
  scholarshipStatus?: ScholarshipStatus;
  scholarshipNotes?: string | null;
  previousSchoolName?: string | null;
  previousSchoolMinerdCode?: string | null;
  statusReason?: string | null;
  statusChangedAtUtc?: string | null;
  /** Solo con el módulo de técnicas: la técnica de la matrícula y si el grado la exige. */
  technicalTrackId?: string | null;
  technicalTrackName?: string | null;
  requiresTechnicalTrack?: boolean;
}

export interface EnrollmentsOverviewDto {
  enrollments: StudentEnrollmentDto[];
  sectionCapacities: SectionCapacitySnapshotDto[];
}

export interface CreateStudentRequest {
  studentCode: string;
  firstName: string;
  lastName: string;
  birthDate: string;
  sigerdExternalId?: string | null;
  sex?: BiologicalSex;
  nationality?: string | null;
  birthPlace?: string | null;
  nationalIdNumber?: string | null;
  birthCertificateReference?: string | null;
  province?: string | null;
  municipality?: string | null;
  sector?: string | null;
  streetAddress?: string | null;
}

export interface UpdateStudentRequest {
  firstName: string;
  lastName: string;
  birthDate: string;
  sigerdExternalId?: string | null;
  sex?: BiologicalSex;
  nationality?: string | null;
  birthPlace?: string | null;
  nationalIdNumber?: string | null;
  birthCertificateReference?: string | null;
  province?: string | null;
  municipality?: string | null;
  sector?: string | null;
  streetAddress?: string | null;
}

export interface BulkStudentImportRow {
  rowNumber: number;
  studentCode: string;
  firstName: string;
  lastName: string;
  birthDate: string;
  sigerdExternalId?: string | null;
  sex?: string | null;
  nationality?: string | null;
  province?: string | null;
  municipality?: string | null;
  sector?: string | null;
  streetAddress?: string | null;
}

export interface BulkStudentImportRequest {
  dryRun: boolean;
  sectionId?: string | null;
  rows: BulkStudentImportRow[];
}

export interface BulkStudentImportRowResult {
  rowNumber: number;
  studentCode: string;
  fullName: string;
  status: string;
  message: string | null;
}

export interface BulkStudentImportResultDto {
  dryRun: boolean;
  totalRows: number;
  validCount: number;
  errorCount: number;
  importedCount: number;
  enrolledCount: number;
  rows: BulkStudentImportRowResult[];
}

export interface CreateGuardianRequest {
  fullName: string;
  email?: string | null;
  phoneNumber?: string | null;
  nationalIdNumber?: string | null;
  secondaryPhoneNumber?: string | null;
  occupation?: string | null;
  workplace?: string | null;
}

export type UpdateGuardianRequest = CreateGuardianRequest;

export interface LinkStudentGuardianRequest {
  guardianId: string;
  relationshipType: string;
  hasAcademicAccess: boolean;
  hasFinancialResponsibility: boolean;
  hasPickupAuthorization: boolean;
}

export interface EnrollStudentRequest {
  studentId: string;
  sectionId: string;
  admissionType?: EnrollmentAdmissionType;
  isRepeatingGrade?: boolean;
  scholarshipStatus?: ScholarshipStatus;
  scholarshipNotes?: string | null;
  previousSchoolName?: string | null;
  previousSchoolMinerdCode?: string | null;
  initialStatus?: "Active" | "PreEnrolled" | "Admitted";
  technicalTrackId?: string | null;
}

export interface ChangeEnrollmentStatusRequest {
  targetStatus: EnrollmentStatus;
  reason?: string | null;
}

export interface TransferStudentSectionRequest {
  targetSectionId: string;
}

export type AttendanceStatus = "Present" | "Absent" | "Late" | "Excused";
export type GradeWorkflowStatus = "Draft" | "Submitted" | "Approved" | "Published";

export interface AttendanceDailyMetricsDto {
  totalEnrolled: number;
  recordedCount: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  dailyAttendancePercentage: number;
}

export interface StudentAttendanceSummaryDto {
  totalDaysRecorded: number;
  presentDays: number;
  absentDays: number;
  lateDays: number;
  excusedDays: number;
  cumulativeAttendancePercentage: number;
}

export interface SectionAttendanceRosterItemDto {
  enrollmentId: string;
  studentId: string;
  studentCode: string;
  studentFullName: string;
  nationalStudentId: string | null;
  attendanceRecordId: string | null;
  status: AttendanceStatus | null;
  justificationNote: string | null;
  recordedByMembershipId: string | null;
  recordedByDisplayName: string | null;
  updatedAtUtc: string | null;
  cumulativeSummary: StudentAttendanceSummaryDto;
  /** Solo en clases técnicas, que mezclan estudiantes de varias secciones. */
  sectionCode?: string | null;
}

export interface SectionAttendanceOverviewDto {
  selectedAcademicYearId: string | null;
  selectedAcademicYearName: string | null;
  selectedSectionId: string | null;
  selectedSectionLabel: string | null;
  selectedDate: string;
  metrics: AttendanceDailyMetricsDto;
  roster: SectionAttendanceRosterItemDto[];
}

export interface AttendanceEntryItemRequest {
  enrollmentId: string;
  status: AttendanceStatus;
  justificationNote?: string | null;
}

export interface RecordSectionAttendanceBatchRequest {
  sectionId: string | null;
  attendanceDate: string;
  entries: AttendanceEntryItemRequest[];
}

export interface AttendanceBatchRecordResultDto {
  sectionId: string | null;
  attendanceDate: string;
  processedCount: number;
  createdCount: number;
  updatedCount: number;
}

export interface EvaluationPolicyVersionDto {
  id: string;
  academicYearId: string;
  academicYearName: string;
  policyCode: string;
  versionNumber: number;
  name: string;
  rulesSpecificationJson: string;
  minPassingScore: number;
  enabledPeriods: string[];
  isValidatedWithPilotSchool: boolean;
  createdAtUtc: string;
}

export interface GradingMetricsDto {
  totalStudentsInSection: number;
  gradedStudentsCount: number;
  approvedEntriesCount: number;
  publishedEntriesCount: number;
  averageScore: number;
  passingStudentsCount: number;
  minPassingScore: number;
}

export interface StudentGradebookRowDto {
  enrollmentId: string;
  studentId: string;
  studentCode: string;
  studentFullName: string;
  gradeEntryId: string | null;
  numericScore: number | null;
  status: GradeWorkflowStatus | null;
  isPassing: boolean | null;
  recordedByMembershipId: string | null;
  recordedByDisplayName: string | null;
  approvedByMembershipId: string | null;
  approvedByDisplayName: string | null;
  correctionReason: string | null;
  updatedAtUtc: string | null;
  periodScores: Record<string, number>;
  /** Solo en clases técnicas, que mezclan estudiantes de varias secciones. */
  sectionCode?: string | null;
}

export interface GradingWorkspaceOverviewDto {
  selectedAcademicYearId: string | null;
  selectedAcademicYearName: string | null;
  selectedSectionId: string | null;
  selectedSectionLabel: string | null;
  selectedSubjectId: string | null;
  selectedSubjectName: string | null;
  selectedPeriodCode: string;
  policies: EvaluationPolicyVersionDto[];
  activePolicy: EvaluationPolicyVersionDto | null;
  metrics: GradingMetricsDto;
  gradebookRows: StudentGradebookRowDto[];
}

export interface CreateEvaluationPolicyRequest {
  finalCalculation: "FourPeriodArithmeticMean";
  academicYearId: string;
  policyCode: string;
  versionNumber: number;
  name: string;
  minPassingScore: number;
  enabledPeriods?: string[];
  notes?: string | null;
  isValidatedWithPilotSchool: boolean;
}

export interface StudentGradeItemRequest {
  enrollmentId: string;
  numericScore: number;
  correctionReason?: string | null;
}

export interface RecordSectionGradesBatchRequest {
  sectionId: string | null;
  subjectId: string;
  evaluationPolicyVersionId: string;
  periodCode: string;
  grades: StudentGradeItemRequest[];
}

export interface GradesBatchRecordResultDto {
  sectionId: string | null;
  subjectId: string;
  periodCode: string;
  processedCount: number;
  createdCount: number;
  updatedCount: number;
}

export interface GradeEntryDto {
  id: string;
  enrollmentId: string;
  subjectId: string;
  evaluationPolicyVersionId: string;
  periodCode: string;
  numericScore: number;
  status: GradeWorkflowStatus;
  recordedByMembershipId: string;
  approvedByMembershipId: string | null;
  correctionReason: string | null;
  updatedAtUtc: string;
}

export interface StudentReportCardReadinessDto {
  enrollmentId: string;
  studentId: string;
  studentCode: string;
  studentFullName: string;
  nationalStudentId: string | null;
  recordedSubjectsCount: number;
  totalGradeSubjectsCount: number;
  periodAverageScore: number | null;
  latestPublishedVersion: number;
  latestSnapshotId: string | null;
  latestPublishedAtUtc: string | null;
}

export interface ReportCardSnapshotDto {
  finalReviewId?: string | null;
  id: string;
  enrollmentId: string;
  studentId: string;
  studentCode: string;
  studentFullName: string;
  gradeAndSectionLabel: string;
  academicYearName: string;
  evaluationPolicyVersionId: string;
  evaluationPolicyName: string;
  periodCode: string;
  versionNumber: number;
  immutablePayloadJson: string;
  publishedByMembershipId: string;
  publishedByDisplayName: string;
  publishedAtUtc: string;
  supersedesSnapshotId: string | null;
  correctionReason: string | null;
}

export interface ReportCardsOverviewDto {
  selectedAcademicYearId: string | null;
  selectedAcademicYearName: string | null;
  selectedSectionId: string | null;
  selectedSectionLabel: string | null;
  selectedPeriodCode: string;
  activeEvaluationPolicyVersionId: string | null;
  activeEvaluationPolicyName: string | null;
  studentReadiness: StudentReportCardReadinessDto[];
  snapshots: ReportCardSnapshotDto[];
}

export interface PublishReportCardRequest {
  enrollmentId: string;
  evaluationPolicyVersionId: string;
  periodCode: string;
  correctionReason?: string | null;
}

export type ApiResult<T> =
  | {
      ok: true;
      status: number;
      data: T;
    }
  | {
      ok: false;
      status: number;
      problem: ProblemDetails;
    };
