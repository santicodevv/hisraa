"use client";

import { useState } from "react";
import type { ModuleAccess } from "@/features/subscriptions/schemas/subscription-schemas";
import { SchoolPagination } from "../../components/school-pagination";
import { moduleState, type SchoolModuleCode } from "../../modules/module-access";
import { paginateRecords } from "../../students/schemas/student-directory";
import { moduleDescription } from "../schemas/settings-tabs";
import styles from "./settings.module.css";

const STATE_LABELS = {
  Enabled: "Disponible",
  ReadOnly: "Solo consulta",
  Disabled: "No contratado",
} as const;

export function SettingsModules({ modules }: { modules: ModuleAccess[] | null }) {
  const [page, setPage] = useState(1);
  const list = paginateRecords(modules ?? [], page, 8);
  return (
    <section className={styles.card} aria-labelledby="settings-modules">
      <div className={styles.cardHead}>
        <div>
          <h2 id="settings-modules">Módulos de tu colegio</h2>
          <p>
            Los módulos no contratados no aparecen en el menú. Para activar uno, comunícate con el
            equipo de Hisraa.
          </p>
        </div>
      </div>
      {!modules ? (
        <p className={styles.error} role="status">
          No se pudieron consultar los módulos del colegio. Actualiza la página para volver a
          intentarlo.
        </p>
      ) : modules.length === 0 ? (
        <p className={styles.muted}>No hay módulos para mostrar.</p>
      ) : (
        <>
          <ul className={styles.modules} key={list.page}>
            {list.rows.map((module, index) => {
              const state = moduleState(modules, module.code as SchoolModuleCode) ?? "Disabled";
              const description = moduleDescription(module.code);
              return (
                <li
                  key={module.code}
                  data-state={state}
                  style={{ animationDelay: `${index * 30}ms` }}
                >
                  <div>
                    <h3>{module.name}</h3>
                    {description && <p>{description}</p>}
                  </div>
                  <span className={styles.state}>{STATE_LABELS[state]}</span>
                </li>
              );
            })}
          </ul>
          {list.pages > 1 && (
            <SchoolPagination
              variant="school"
              page={list.page}
              pages={list.pages}
              total={list.total}
              onPage={setPage}
            />
          )}
        </>
      )}
    </section>
  );
}
