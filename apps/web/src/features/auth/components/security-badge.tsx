import { LockIcon } from "./auth-icons";
import styles from "./auth-layout.module.css";

export function SecurityBadge() {
  return (
    <div className={styles.securityBadge}>
      <LockIcon />
      Acceso seguro
    </div>
  );
}
