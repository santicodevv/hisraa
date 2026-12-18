import Link from "next/link";
import { ArrowRight, Info } from "lucide-react";
import { PENDING_EXAMS_HREF } from "../../pending-exams/schemas/pending-exam-schemas";
import styles from "./reinscriptions.module.css";

/** Aviso: los exámenes de asignaturas pendientes ya no se registran aquí, sino en su propia sección. */
export function ReinscriptionPendingNotice({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <p className={styles.pendingNotice} role="note">
      <Info size={15} aria-hidden="true" />
      <span>
        {count === 1 ? "1 estudiante debe" : `${count} estudiantes deben`} asignaturas del año
        anterior. Sus exámenes se registran en{" "}
        <Link href={PENDING_EXAMS_HREF} className={styles.pendingNoticeLink}>
          Exámenes pendientes
          <ArrowRight size={13} aria-hidden="true" />
        </Link>
      </span>
    </p>
  );
}
