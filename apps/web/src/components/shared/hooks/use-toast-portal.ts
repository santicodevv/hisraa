"use client";

import { useMemo, useSyncExternalStore } from "react";
import { createToastPortalStore } from "../notification-portal-store";

export function useToastPortal() {
  const store = useMemo(() => createToastPortalStore(), []);
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
}
