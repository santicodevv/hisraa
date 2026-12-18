import Link from "next/link";
import { CircleCheck, Clock, FileCheck2, Phone, School, UserRound, XCircle } from "lucide-react";
import {
  ADMISSION_STATUS_META,
  type AdmissionApplicationDto,
  type AdmissionDocumentProgress,
} from "../schemas/admission-schemas";
import styles from "./admissions.module.css";

function contactOf(guardianPhone?: string | null, guardianEmail?: string | null) {
  return [guardianPhone, guardianEmail].filter(Boolean).join(" · ");
}

function StatusIcon({ status }: { status: AdmissionApplicationDto["status"] }) {
  if (status === "Accepted") return <CircleCheck size={13} strokeWidth={2.2} aria-hidden="true" />;
  if (status === "Rejected") return <XCircle size={13} strokeWidth={2.2} aria-hidden="true" />;
  return <Clock size={13} strokeWidth={2.2} aria-hidden="true" />;
}

export function AdmissionRow({
  item,
  docs,
  index,
  canManage,
  isPending,
  onEdit,
  onAccept,
  onReject,
}: {
  item: AdmissionApplicationDto;
  docs: AdmissionDocumentProgress;
  index: number;
  canManage: boolean;
  isPending: boolean;
  onEdit: () => void;
  onAccept: () => void;
  onReject: () => void;
}) {
  const meta = ADMISSION_STATUS_META[item.status];
  const pending = item.status === "Pending";
  const accepted = item.status === "Accepted";
  const rejected = item.status === "Rejected";
  const contact = contactOf(item.guardianPhoneNumber, item.guardianEmail);
  const statusTone = accepted ? "success" : rejected ? "error" : "warning";
  const docsTone =
    docs.missingMandatory.length > 0
      ? "warning"
      : docs.total > 0 && docs.received === docs.total
        ? "success"
        : "muted";

  return (
    <li
      className={styles.admissionCard}
      data-inactive={rejected || undefined}
      style={{ animationDelay: `${Math.min(index, 8) * 25}ms` }}
    >
      <div className={styles.cardMain}>
        <div className={styles.cardTitleLine}>
          {accepted && item.studentId ? (
            <Link className={styles.cardNameLink} href={`/students/${item.studentId}`}>
              {item.fullName}
            </Link>
          ) : (
            <span className={styles.cardName}>{item.fullName}</span>
          )}
          <span className={styles.cardCode}>
            · {item.studentCode ? `Expediente ${item.studentCode}` : item.birthDate.slice(0, 10)}
          </span>
        </div>

        <div className={styles.cardStatusLine}>
          <span className={styles.statusChip} data-tone={statusTone}>
            <StatusIcon status={item.status} />
            {meta.label}
          </span>
          <span className={styles.cardDetail}>
            · {item.requestedGradeLevelName} · {item.academicYearCode}
          </span>
        </div>

        <ul className={styles.chipRow} aria-label="Información de la solicitud">
          <li className={styles.infoChip} data-tone="guardian">
            <UserRound size={12} aria-hidden="true" />
            {item.guardianFullName} · {item.guardianRelationship}
          </li>
          {contact && (
            <li className={styles.infoChip} data-tone="muted">
              <Phone size={11} aria-hidden="true" />
              {contact}
            </li>
          )}
          {item.previousSchoolName && (
            <li className={styles.infoChip} data-tone="muted">
              <School size={12} aria-hidden="true" />
              {item.previousSchoolName}
            </li>
          )}
          <li
            className={styles.infoChip}
            data-tone={docsTone}
            title={
              docs.missingMandatory.length > 0
                ? `Faltan: ${docs.missingMandatory.join(", ")}`
                : undefined
            }
          >
            <FileCheck2 size={12} aria-hidden="true" />
            {docs.received} de {docs.total} recibidos
            {docs.missingMandatory.length > 0
              ? ` · Faltan ${docs.missingMandatory.length} obligatorios`
              : ""}
          </li>
        </ul>

        {rejected && item.decisionReason && (
          <p className={styles.rejectionReason} title={item.decisionReason}>
            Motivo: {item.decisionReason}
          </p>
        )}
      </div>

      {pending && canManage ? (
        <div className={styles.cardSide}>
          <div
            className={styles.cardActionGroup}
            role="group"
            aria-label={`Acciones para ${item.fullName}`}
          >
            <button
              type="button"
              className={styles.cardActionBtn}
              disabled={isPending}
              aria-label={`Editar solicitud de ${item.fullName}`}
              onClick={onEdit}
            >
              Editar
            </button>
            <button
              type="button"
              className={styles.cardActionBtn}
              data-success="true"
              disabled={isPending}
              aria-label={`Aceptar solicitud de ${item.fullName}`}
              onClick={onAccept}
            >
              Aceptar
            </button>
            <button
              type="button"
              className={styles.cardActionBtn}
              data-danger="true"
              disabled={isPending}
              aria-label={`Rechazar solicitud de ${item.fullName}`}
              onClick={onReject}
            >
              Rechazar
            </button>
          </div>
        </div>
      ) : accepted && item.studentId ? (
        <div className={styles.cardSide}>
          <div className={styles.cardActionGroup}>
            <Link href={`/students/${item.studentId}`} className={styles.cardActionBtn}>
              Ver ficha
            </Link>
          </div>
        </div>
      ) : null}
    </li>
  );
}
