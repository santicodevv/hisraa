import Link from "next/link";
import { ChevronRight, Lock, UsersRound } from "lucide-react";
import { placementStudentsLabel } from "../../enrollments/schemas/placement-schemas";
import {
  technicalClassHref,
  technicalClassTitle,
  technicalSectionsLabel,
  type TechnicalClassDto,
} from "../schemas/technical-class";
import styles from "./courses.module.css";

/** Clase técnica del docente: un módulo con estudiantes de varias secciones. */
export function TechnicalClassCard({ item, index }: { item: TechnicalClassDto; index: number }) {
  return (
    <Link
      href={technicalClassHref(item.teacherAssignmentId)}
      className={styles.card}
      style={{ animationDelay: `${Math.min(index, 8) * 30}ms` }}
    >
      <div className={styles.cardHead}>
        <div className={styles.cardTitleBlock}>
          <h3 className={styles.cardTitle}>{item.subjectName}</h3>
          <div className={styles.cardPills}>
            <span className={`${styles.courseBadge} ${styles.courseBadgePrimary}`}>
              {technicalClassTitle(item)}
            </span>
            {item.isClosed && (
              <span className={styles.closedPill}>
                <Lock size={11} aria-hidden="true" />
                Cerrado
              </span>
            )}
          </div>
        </div>
        <span className={styles.cardArrow} aria-hidden="true">
          <ChevronRight size={17} />
        </span>
      </div>
      <div className={styles.cardFoot}>
        <p className={styles.tutorLine}>
          <UsersRound size={14} aria-hidden="true" />
          <span>
            {[placementStudentsLabel(item.studentCount), technicalSectionsLabel(item.sectionCodes)]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </p>
      </div>
    </Link>
  );
}
