"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { portalSlugSchema } from "../schemas/portal-entry-schema";

const PUBLIC_HOST = "hisraa.com";
const subscribe = () => () => {};

/** Lleva al portal del colegio. La página pública siempre se sirve en el dominio base. */
export function usePortalEntry() {
  const host = useSyncExternalStore(
    subscribe,
    () => window.location.host,
    () => PUBLIC_HOST,
  );
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const change = (next: string) => {
    setValue(next);
    setError(null);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = portalSlugSchema.safeParse(value);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? null);
      return;
    }
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Es otro origen: el subdominio del colegio.
    window.location.assign(`${window.location.protocol}//${parsed.data}.${host}/`);
  };
  return { host, value, error, change, submit };
}
