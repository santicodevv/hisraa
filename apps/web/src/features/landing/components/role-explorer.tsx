"use client";

import { ROLES, useRoleExplorer } from "../hooks/use-role-explorer";
import styles from "./landing-page.module.css";

export function RoleExplorer() {
  const { selected, setSelected, role } = useRoleExplorer();
  return (
    <div className={styles.roles}>
      <div className={styles.roleNames} role="group" aria-label="Elige un rol">
        {ROLES.map(({ name }, index) => (
          <button
            key={name}
            type="button"
            aria-pressed={selected === index}
            onClick={() => setSelected(index)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className={styles.roleDetail} aria-live="polite">
        <div key={role.name}>
          <p>{role.summary}</p>
          <ul>
            {role.tasks.map((task) => (
              <li key={task}>{task}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
