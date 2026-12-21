"use client";
import { createContext, useContext, type ReactNode } from "react";

/**
 * Indica si el colegio NO contrató el módulo de técnicas. Por defecto es `false`: si no se
 * conoce el estado de los módulos el portal sigue mostrando lo de siempre.
 */
const TechnicalHiddenContext = createContext(false);

export function TechnicalModuleProvider({
  hidden,
  children,
}: {
  hidden: boolean;
  children: ReactNode;
}) {
  return (
    <TechnicalHiddenContext.Provider value={hidden}>{children}</TechnicalHiddenContext.Provider>
  );
}

export function useTechnicalHidden(): boolean {
  return useContext(TechnicalHiddenContext);
}
