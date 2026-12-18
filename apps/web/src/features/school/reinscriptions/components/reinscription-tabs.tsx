import type {
  ReinscriptionsWorkspaceState,
  WorkspaceView,
} from "../hooks/use-reinscriptions-workspace";
import styles from "./reinscriptions.module.css";

export function ReinscriptionTabs({ state: s }: { state: ReinscriptionsWorkspaceState }) {
  const tabs: Array<{ value: WorkspaceView; label: string; count?: number }> = [
    { value: "endOfYear", label: "Fin de año", count: s.rows.length },
    { value: "pending", label: "Asignaturas pendientes", count: s.pendingRows.length },
  ];
  return (
    <div className={styles.tabs} role="tablist" aria-label="Vista de reinscripciones">
      {tabs.map((tab) => {
        const active = s.view === tab.value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={`reinscription-panel-${tab.value}`}
            className={styles.tab}
            data-active={active}
            onClick={() => s.setView(tab.value)}
          >
            {tab.label}
            <span className={styles.tabCount} data-tone={tab.value}>
              {tab.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
