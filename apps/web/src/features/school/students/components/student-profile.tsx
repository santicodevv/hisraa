import Link from "next/link";
import { ArrowLeft, CircleCheck, CircleMinus, Pencil, Power } from "lucide-react";
import { useStudentProfile } from "../hooks/use-student-profile";
import { calculateStudentAge } from "../schemas/students-schemas";
import type { StudentProfileTab } from "../student-navigation";
import { StudentProfileSummary } from "./student-profile-summary";
import { StudentProfileGuardians } from "./student-profile-guardians";
import { StudentProfileEnrollments } from "./student-profile-enrollments";
import { StudentHealthCard } from "./student-health-card";
import { StudentDocumentsPanel } from "./student-documents-panel";
import type { ReturnTypeOfStudents } from "../hooks/use-students-workspace";
import type { GuardianDocumentsState } from "../hooks/use-guardian-documents";
import type { StudentHealthState } from "../hooks/use-student-health";
import type { StudentDocumentsState } from "../hooks/use-student-documents";
import { useTechnicalHidden } from "../../modules/technical-module-context";
import { lacksTechnicalTrack } from "../../technical-tracks/schemas/technical-enrollment-schemas";
import styles from "./students.module.css";

const PROFILE_TABS: readonly { value: StudentProfileTab; label: string }[] = [
  { value: "summary", label: "Resumen" },
  { value: "guardians", label: "Responsables" },
  { value: "enrollments", label: "Matrículas" },
  { value: "documents", label: "Documentos" },
];

export function StudentProfile({
  state: s,
  canManageStudents,
  canManageEnrollments,
  documents,
  health,
  studentDocuments,
}: {
  state: ReturnTypeOfStudents;
  canManageStudents: boolean;
  canManageEnrollments: boolean;
  documents?: GuardianDocumentsState;
  health?: StudentHealthState;
  studentDocuments?: StudentDocumentsState;
}) {
  const { back, tab, setTab, contentRef, onPointerDown, onKeyDown } = useStudentProfile();
  const technicalHidden = useTechnicalHidden();
  const student = s.selectedStudent;
  if (!student) return null;

  const missingTrack = !technicalHidden && lacksTechnicalTrack(student.latestEnrollment);
  const trackName = technicalHidden ? null : (student.latestEnrollment?.technicalTrackName ?? null);
  const activeEnrollment =
    student.latestEnrollment?.status === "Active" ? student.latestEnrollment : null;
  const subtitle = [
    student.studentCode,
    `${calculateStudentAge(student.birthDate)} años`,
    activeEnrollment
      ? `${activeEnrollment.gradeLevelName} ${activeEnrollment.sectionCode} · ${activeEnrollment.academicYearCode}`
      : "Sin matrícula vigente",
    activeEnrollment && trackName ? `Técnica ${trackName}` : null,
    student.sigerdExternalId ? `SIGERD ${student.sigerdExternalId}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className={styles.profileShell}>
      <header className={styles.profileHeader}>
        <div className={styles.profileHeaderMain}>
          <Link href={back} className={styles.backLink}>
            <ArrowLeft size={14} aria-hidden="true" />
            Volver a Estudiantes
          </Link>
          <div className={styles.profileTitleRow}>
            <h1 className={styles.profileTitle}>{student.fullName}</h1>
            <span
              className={styles.statusChip}
              data-tone={student.isActive ? "success" : "neutral"}
            >
              {student.isActive ? (
                <CircleCheck size={13} strokeWidth={2.2} aria-hidden="true" />
              ) : (
                <CircleMinus size={13} strokeWidth={2.2} aria-hidden="true" />
              )}
              {student.isActive ? "Activo" : "Inactivo"}
            </span>
            {missingTrack && (
              <span className={`${styles.statusChip} animate-fade-in-up`} data-tone="warning">
                Sin técnica registrada
              </span>
            )}
          </div>
          <p className={styles.profileSubtitle}>{subtitle}</p>
        </div>

        {canManageStudents && (
          <div className={styles.profileActions}>
            <button
              type="button"
              className={styles.secondaryAction}
              disabled={s.isPending}
              onClick={() => s.openEditStudent(student)}
            >
              <Pencil size={14} aria-hidden="true" />
              Editar ficha
            </button>
            <button
              type="button"
              className={student.isActive ? styles.dangerAction : styles.secondaryAction}
              disabled={s.isPending}
              onClick={() =>
                s.handleToggleStudentActive(student.id, student.fullName, student.isActive)
              }
            >
              <Power size={14} aria-hidden="true" />
              {student.isActive ? "Desactivar expediente" : "Activar expediente"}
            </button>
          </div>
        )}
      </header>

      <nav
        aria-label="Secciones de la ficha del estudiante"
        className={styles.profileTabs}
        role="tablist"
        onPointerDownCapture={onPointerDown}
        onKeyDownCapture={onKeyDown}
      >
        {PROFILE_TABS.map(({ value, label }) => {
          const active = tab === value;
          return (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={active}
              data-active={active}
              className={styles.profileTab}
              onClick={() => setTab(value)}
            >
              {label}
            </button>
          );
        })}
      </nav>

      <div ref={contentRef} className="min-w-0">
        {tab === "guardians" ? (
          <StudentProfileGuardians state={s} canManage={canManageStudents} documents={documents} />
        ) : tab === "enrollments" ? (
          <StudentProfileEnrollments state={s} canManage={canManageEnrollments} />
        ) : tab === "documents" ? (
          studentDocuments ? (
            <StudentDocumentsPanel state={studentDocuments} />
          ) : null
        ) : (
          <div className="space-y-6">
            <StudentProfileSummary student={student} />
            {health && <StudentHealthCard state={health} />}
          </div>
        )}
      </div>
    </div>
  );
}
