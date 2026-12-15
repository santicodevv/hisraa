import {
  REINSCRIPTION_RESULT_META,
  REINSCRIPTION_RESULT_ORDER,
} from "../schemas/reinscription-schemas";
import type { ReinscriptionsWorkspaceState } from "../hooks/use-reinscriptions-workspace";
import styles from "./reinscriptions.module.css";

export function ReinscriptionSummary({ state: s }: { state: ReinscriptionsWorkspaceState }) {
  const chips = [
    ...REINSCRIPTION_RESULT_ORDER.map((result) => ({
      label: REINSCRIPTION_RESULT_META[result].summaryLabel,
      value: s.summary.results[result],
    })),
    { label: "Reinscritos", value: s.summary.reinscribed },
    { label: "No regresan", value: s.summary.notReturning },
    { label: "Sin decidir", value: s.summary.undecided },
  ];
  return (
    <section className={styles.chips} aria-label="Resumen de reinscripciones">
      {chips.map((chip, index) => (
        <div key={chip.label} className={styles.chip} style={{ animationDelay: `${index * 30}ms` }}>
          <span className={styles.chipValue}>{chip.value}</span>
          <span className={styles.chipLabel}>{chip.label}</span>
        </div>
      ))}
    </section>
  );
}
