import Link from "next/link";
import { CircleCheck, CircleMinus, Phone, Plus, UserRound } from "lucide-react";
import type { StudentDto } from "@/lib/api/types";
import { summarizeStudentGuardians } from "../schemas/student-directory";
import { useTechnicalHidden } from "../../modules/technical-module-context";
import { lacksTechnicalTrack } from "../../technical-tracks/schemas/technical-enrollment-schemas";
import styles from "./students.module.css";

function withProfileTab(baseHref: string, tab: "guardians"): string {
  const separator = baseHref.includes("?") ? "&" : "?";
  return `${baseHref}${separator}tab=${tab}`;
}

export function StudentDirectoryRow({
  student,
  href,
  index,
  canEdit = false,
  onEdit,
}: {
  student: StudentDto;
  href: string;
  index: number;
  canEdit?: boolean;
  onEdit?: () => void;
}) {
  const technicalHidden = useTechnicalHidden();
  const missingTrack = !technicalHidden && lacksTechnicalTrack(student.latestEnrollment);
  const activeEnrollment =
    student.latestEnrollment?.status === "Active" ? student.latestEnrollment : null;
  const guardianSummary = summarizeStudentGuardians(student.guardians);
  const primaryGuardian = student.guardians[0] ?? null;

  const guardiansHref = withProfileTab(href, "guardians");

  return (
    <li
      className={styles.studentCard}
      data-inactive={!student.isActive}
      style={{ animationDelay: `${Math.min(index, 8) * 25}ms` }}
    >
      <div className={styles.cardMain}>
        <div className={styles.cardTitleLine}>
          <Link href={href} className={styles.cardName}>
            {student.fullName}
          </Link>
          <span className={styles.cardCode}>· {student.studentCode}</span>
        </div>

        <div className={styles.cardStatusLine}>
          <span className={styles.statusChip} data-tone={student.isActive ? "success" : "neutral"}>
            {student.isActive ? (
              <CircleCheck size={13} strokeWidth={2.2} aria-hidden="true" />
            ) : (
              <CircleMinus size={13} strokeWidth={2.2} aria-hidden="true" />
            )}
            {student.isActive ? "Activo" : "Inactivo"}
          </span>
          <span className={styles.cardDetail}>
            ·{" "}
            {activeEnrollment
              ? `${activeEnrollment.gradeLevelName} ${activeEnrollment.sectionCode} · ${activeEnrollment.academicYearCode}`
              : student.isActive
                ? "Sin matrícula vigente"
                : "Expediente inactivo"}
          </span>
        </div>

        <ul className={styles.chipRow} aria-label="Datos vinculados">
          <li
            className={styles.infoChip}
            data-tone={guardianSummary.displayName ? "guardian" : "warning"}
          >
            <UserRound size={12} aria-hidden="true" />
            {guardianSummary.displayName
              ? guardianSummary.additionalCount > 0
                ? `${guardianSummary.displayName} (+${guardianSummary.additionalCount})`
                : primaryGuardian?.relationshipType
                  ? `${guardianSummary.displayName} · ${primaryGuardian.relationshipType}`
                  : guardianSummary.displayName
              : "Sin responsable"}
          </li>
          {primaryGuardian?.phoneNumber && (
            <li className={styles.infoChip} data-tone="muted">
              <Phone size={11} aria-hidden="true" />
              {primaryGuardian.phoneNumber}
            </li>
          )}
          {missingTrack && (
            <li className={`${styles.infoChip} animate-fade-in-up`} data-tone="warning">
              Sin técnica registrada
            </li>
          )}
          {student.sigerdExternalId && (
            <li className={styles.infoChip} data-tone="muted">
              SIGERD · {student.sigerdExternalId}
            </li>
          )}
        </ul>
      </div>

      <div className={styles.cardSide}>
        <div
          className={styles.cardActionGroup}
          role="group"
          aria-label={`Acciones para ${student.fullName}`}
        >
          <Link href={href} className={styles.cardActionBtn}>
            Ficha
          </Link>
          {canEdit && onEdit && (
            <button type="button" className={styles.cardActionBtn} onClick={onEdit}>
              Editar
            </button>
          )}
        </div>

        {!guardianSummary.displayName && (
          <div className={styles.cardFooterMeta}>
            <Link href={guardiansHref} className={styles.cardQuickLink}>
              <Plus size={13} aria-hidden="true" />
              Vincular responsable
            </Link>
          </div>
        )}
      </div>
    </li>
  );
}
