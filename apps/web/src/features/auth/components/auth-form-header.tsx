import styles from "./auth-layout.module.css";

export interface AuthFormHeaderProps {
  id: string;
  title: string;
  description: string;
}

export function AuthFormHeader({ id, title, description }: AuthFormHeaderProps) {
  return (
    <header className={styles.formHeader}>
      <h1 id={id} tabIndex={-1} data-login-focus>
        {title}
      </h1>
      <p>{description}</p>
    </header>
  );
}
