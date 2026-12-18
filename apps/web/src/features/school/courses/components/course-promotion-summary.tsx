import { CalendarClock, CircleCheck, Lock, RotateCcw, Star } from "lucide-react";
import type { ReactNode } from "react";
import type { PromotionCounts, PromotionOption } from "../schemas/course-promotion-schemas";
import styles from "./courses.module.css";

type Tone = "undecided" | "success" | "warning" | "error";

/** Tarjetas de resumen; ocultan los resultados que el colegio desactivó. */
export function CoursePromotionSummary({
  counts,
  available,
}: {
  counts: PromotionCounts;
  available: readonly PromotionOption[];
}) {
  const cards: Array<{
    key: string;
    tone: Tone;
    icon: ReactNode;
    label: string;
    shortLabel: string;
    value: number;
    visible: boolean;
  }> = [
    {
      key: "undecided",
      tone: "undecided",
      icon: <CalendarClock size={15} aria-hidden="true" />,
      label: "Por decidir",
      shortLabel: "Por decidir",
      value: counts.undecided,
      visible: true,
    },
    {
      key: "Promoted",
      tone: "success",
      icon: <CircleCheck size={15} aria-hidden="true" />,
      label: "Promovidos",
      shortLabel: "Promovidos",
      value: counts.results.Promoted,
      visible: true,
    },
    {
      key: "PromotedWithPending",
      tone: "warning",
      icon: <Lock size={15} aria-hidden="true" />,
      label: "Con pendientes",
      shortLabel: "Con pendientes",
      value: counts.results.PromotedWithPending,
      visible: available.includes("PromotedWithPending"),
    },
    {
      key: "SpecialEvaluation",
      tone: "warning",
      icon: <Star size={15} aria-hidden="true" />,
      label: "Evaluación especial",
      shortLabel: "Eval. esp.",
      value: counts.results.SpecialEvaluation,
      visible: available.includes("SpecialEvaluation"),
    },
    {
      key: "Repeats",
      tone: "error",
      icon: <RotateCcw size={15} aria-hidden="true" />,
      label: "Repiten",
      shortLabel: "Repiten",
      value: counts.results.Repeats,
      visible: true,
    },
  ];
  return (
    <ul className={styles.pSummary} aria-label="Resumen de la promoción">
      {cards
        .filter((card) => card.visible)
        .map((card, index) => (
          <li
            key={card.key}
            className={styles.pSummaryCard}
            data-tone={card.tone}
            style={{ animationDelay: `${index * 30}ms` }}
          >
            {card.icon}
            <span className={styles.pLongLabel}>{card.label}:</span>
            <span className={styles.pShortLabel}>{card.shortLabel}</span>
            <strong className="tabular-nums">{card.value}</strong>
          </li>
        ))}
    </ul>
  );
}
