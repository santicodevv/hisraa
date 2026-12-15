import Image from "next/image";
import styles from "./auth-layout.module.css";

export function AuthIllustration() {
  return (
    <div className={styles.illustration} aria-hidden="true">
      <Image
        src="/images/auth/login-illustration.svg"
        width={520}
        height={325}
        alt=""
        unoptimized
        loading="eager"
      />
    </div>
  );
}
