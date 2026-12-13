import { useState } from "react";
import { Button } from "@/components/ui/button";
import { placementStudentsLabel } from "../schemas/placement-schemas";
import type { PlacementsState } from "../hooks/use-placements";
import styles from "./placements.module.css";

export function PlacementFooter({ state: p }: { state: PlacementsState }) {
  const open = p.canPlace && p.draftCount > 0;
  // Conserva el último total mientras el pie se desvanece.
  const [shown, setShown] = useState(p.draftCount);
  if (p.draftCount > 0 && p.draftCount !== shown) setShown(p.draftCount);
  const count = p.draftCount > 0 ? p.draftCount : shown;
  return (
    <div
      className={styles.footer}
      data-open={open}
      inert={!open}
      role="region"
      aria-label="Ubicación pendiente"
    >
      <span className={styles.footerText} aria-live="polite">
        {placementStudentsLabel(count)} con sección elegida
      </span>
      <div className={styles.footerActions}>
        <Button variant="outline" disabled={p.isPending} onClick={p.discardDrafts}>
          Descartar
        </Button>
        <Button disabled={p.isPending || p.draftCount === 0} onClick={p.save}>
          {p.isPending ? "Ubicando…" : `Ubicar ${placementStudentsLabel(count)}`}
        </Button>
      </div>
    </div>
  );
}
