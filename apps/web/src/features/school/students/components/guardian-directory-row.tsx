import Link from "next/link";
import { GraduationCap, Link2Off, Mail, Phone, Users } from "lucide-react";
import type { GuardianDto, StudentDto } from "@/lib/api/types";
import styles from "./students.module.css";

export function GuardianDirectoryRow({
  guardian,
  students,
  index,
  canCreate,
  canReadDocuments,
  isPending,
  onEdit,
  onOpenDocuments,
}: {
  guardian: GuardianDto;
  students: readonly StudentDto[];
  index: number;
  canCreate: boolean;
  canReadDocuments: boolean;
  isPending: boolean;
  onEdit: () => void;
  onOpenDocuments: () => void;
}) {
  const linkedCount = students.length || guardian.linkedStudentsCount;
  const hasLinks = linkedCount > 0;
  const phones = [guardian.phoneNumber, guardian.secondaryPhoneNumber].filter(Boolean).join(" · ");
  const detailParts = [guardian.occupation, guardian.workplace].filter(Boolean).join(" · ");

  return (
    <li className={styles.studentCard} style={{ animationDelay: `${Math.min(index, 8) * 25}ms` }}>
      <div className={styles.cardMain}>
        <div className={styles.cardTitleLine}>
          <span className={styles.cardName}>{guardian.fullName}</span>
          {guardian.nationalIdNumber && (
            <span className={styles.cardCode}>· {guardian.nationalIdNumber}</span>
          )}
        </div>

        <div className={styles.cardStatusLine}>
          <span className={styles.statusChip} data-tone={hasLinks ? "success" : "warning"}>
            {hasLinks ? (
              <Users size={12} strokeWidth={2.2} aria-hidden="true" />
            ) : (
              <Link2Off size={12} strokeWidth={2.2} aria-hidden="true" />
            )}
            {hasLinks
              ? linkedCount === 1
                ? "1 estudiante"
                : `${linkedCount} estudiantes`
              : "Sin vínculos"}
          </span>
          {detailParts && <span className={styles.cardDetail}>· {detailParts}</span>}
        </div>

        <ul className={styles.chipRow} aria-label="Datos de contacto y estudiantes vinculados">
          {phones && (
            <li className={styles.infoChip} data-tone="guardian">
              <Phone size={11} aria-hidden="true" />
              {phones}
            </li>
          )}
          {guardian.email ? (
            <li className={styles.infoChip} data-tone="muted">
              <Mail size={11} aria-hidden="true" />
              {guardian.email}
            </li>
          ) : (
            !phones && (
              <li className={styles.infoChip} data-tone="muted">
                Sin teléfono ni correo
              </li>
            )
          )}
          {students.map((student) => (
            <li key={student.id}>
              <Link href={`/students/${student.id}?tab=guardians`} className={styles.infoChipLink}>
                <GraduationCap size={12} aria-hidden="true" />
                {student.fullName}
              </Link>
            </li>
          ))}
        </ul>
      </div>

      {(canCreate || canReadDocuments) && (
        <div className={styles.cardSide}>
          <div
            className={styles.cardActionGroup}
            role="group"
            aria-label={`Acciones para ${guardian.fullName}`}
          >
            {canCreate && (
              <button
                type="button"
                className={styles.cardActionBtn}
                disabled={isPending}
                aria-label={`Editar a ${guardian.fullName}`}
                onClick={onEdit}
              >
                Editar
              </button>
            )}
            {canReadDocuments && (
              <button
                type="button"
                className={styles.cardActionBtn}
                disabled={isPending}
                aria-label={`Ver documentos de ${guardian.fullName}`}
                onClick={onOpenDocuments}
              >
                Documentos
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
