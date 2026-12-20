"use client";
import { useState } from "react";

/** Conserva el último valor no nulo para que un diálogo pueda animar su salida con su contenido. */
export function useRetained<T>(value: T | null): T | null {
  const [retained, setRetained] = useState<T | null>(value);
  if (value !== null && value !== retained) setRetained(value);
  return value ?? retained;
}
