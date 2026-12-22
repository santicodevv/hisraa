"use client";
import { createContext, useContext, type ReactNode } from "react";

/**
 * Estado del módulo de técnicas visto por el portal. Por defecto no oculta nada y no permite
 * editar: si no se conoce el estado de los módulos el portal sigue mostrando lo de siempre.
 */
interface TechnicalModuleValue {
  /** El colegio NO contrató el módulo (Disabled). */
  hidden: boolean;
  /** El módulo está vigente (Enabled): permite editar. En solo lectura (ReadOnly) es `false`. */
  writable: boolean;
}

const TechnicalModuleContext = createContext<TechnicalModuleValue>({
  hidden: false,
  writable: false,
});

export function TechnicalModuleProvider({
  hidden,
  writable = false,
  children,
}: {
  hidden: boolean;
  writable?: boolean;
  children: ReactNode;
}) {
  return (
    <TechnicalModuleContext.Provider value={{ hidden, writable: writable && !hidden }}>
      {children}
    </TechnicalModuleContext.Provider>
  );
}

export function useTechnicalHidden(): boolean {
  return useContext(TechnicalModuleContext).hidden;
}

export function useTechnicalWritable(): boolean {
  return useContext(TechnicalModuleContext).writable;
}
