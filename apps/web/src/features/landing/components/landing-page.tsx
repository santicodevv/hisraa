import Image from "next/image";
import { landingDisplayFont } from "@/lib/fonts/landing-font";
import { schoolFont } from "@/lib/fonts/school-font";
import { cn } from "@/lib/utils";
import styles from "./landing-page.module.css";
import { PortalEntryForm } from "./portal-entry-form";
import { ReportDemo } from "./report-demo";
import { RoleExplorer } from "./role-explorer";
import { YearStages } from "./year-stages";

const NAVIGATION = [
  { href: "#ano-escolar", label: "El año escolar" },
  { href: "#roles", label: "Quién lo usa" },
  { href: "#seguridad", label: "Seguridad" },
  { href: "#empezar", label: "Cómo empezar" },
];

const LOCAL_RULES = [
  {
    term: "Cuatro períodos y una final",
    detail: "P1, P2, P3 y P4, con la calificación final calculada a partir de ellos.",
  },
  {
    term: "Completiva y extraordinaria",
    detail: "Registra la nota de la prueba y Hisraa aplica el porcentaje que corresponde.",
  },
  {
    term: "Politécnicos",
    detail: "Técnicas, módulos formativos y cupos por grado, dentro del mismo boletín.",
  },
  {
    term: "Tandas, grados y secciones",
    detail: "Cada curso se llama como lo llama tu colegio, por ejemplo 5.º de Secundaria B.",
  },
];

const SECURITY = [
  {
    title: "Cada colegio, por separado",
    text: "Tu portal tiene su propia dirección, y la base de datos impide que un colegio vea los datos de otro.",
  },
  {
    title: "Cada persona, con su cuenta",
    text: "Los permisos dependen del rol, y la verificación en dos pasos está disponible.",
  },
  {
    title: "Cada cambio, con nombre y fecha",
    text: "Publicar notas, cambiar un docente o retirar a un estudiante queda registrado.",
  },
];

const START_STEPS = [
  { title: "Conversamos", text: "Revisamos cómo trabaja tu colegio.", owner: "Juntos" },
  {
    title: "Nos envías los datos",
    text: "Cursos, materias, personal y estudiantes. Puede ser en Excel.",
    owner: "Tu colegio",
  },
  {
    title: "Preparamos el portal",
    text: "Creamos el año escolar, los cursos, los usuarios y la carga docente.",
    owner: "Hisraa",
  },
  {
    title: "Capacitamos al equipo",
    text: "Sesiones cortas para dirección, secretaría y docentes.",
    owner: "Hisraa",
  },
  {
    title: "Empiezas a usarlo",
    text: "El colegio arranca con nuestro acompañamiento.",
    owner: "Juntos",
  },
];

export function LandingPage() {
  return (
    <div className={cn(landingDisplayFont.variable, schoolFont.variable, styles.page)}>
      <div className={styles.hero}>
        <header className={styles.header}>
          <a href="#inicio" aria-label="Hisraa, ir al inicio">
            <Image
              src="/brand/hisraa-horizontal-blanco.svg"
              alt=""
              width={124}
              height={30}
              priority
            />
          </a>
          <nav aria-label="Secciones">
            {NAVIGATION.map(({ href, label }) => (
              <a key={href} href={href}>
                {label}
              </a>
            ))}
          </nav>
          <a href="#entrar" className={styles.headerAction}>
            Entrar a mi colegio
          </a>
        </header>
        <section id="inicio" className={styles.intro}>
          <h1>Del primer día de clases al último boletín.</h1>
          <div>
            <p>
              Hisraa es la plataforma web donde los colegios dominicanos llevan sus inscripciones,
              cursos, asistencia, calificaciones y boletines.
            </p>
            <a href="#empezar" className={styles.light}>
              Ver cómo empezar
            </a>
          </div>
        </section>
      </div>

      <main>
        <div className={styles.demo}>
          <ReportDemo />
        </div>

        <section id="ano-escolar" className={styles.section}>
          <h2>Un solo lugar para lo que hoy está entre cuadernos, Excel y mensajes.</h2>
          <YearStages />
        </section>

        <section id="roles" className={styles.rolesBand}>
          <div className={styles.section}>
            <h2>Cada quien entra y encuentra su trabajo.</h2>
            <RoleExplorer />
          </div>
        </section>

        <section className={cn(styles.section, styles.local)}>
          <h2>Habla como la escuela dominicana.</h2>
          <dl>
            {LOCAL_RULES.map(({ term, detail }) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{detail}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="seguridad" className={styles.security}>
          <div className={styles.section}>
            <h2>Las notas de un estudiante no son de todo el mundo.</h2>
            <div className={styles.securityList}>
              {SECURITY.map(({ title, text }) => (
                <div key={title}>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="empezar" className={cn(styles.section, styles.start)}>
          <div>
            <h2>No tienes que montarlo tú.</h2>
            <p>El equipo de Hisraa configura el portal contigo y acompaña el arranque.</p>
          </div>
          <ol>
            {START_STEPS.map(({ title, text, owner }) => (
              <li key={title}>
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
                <span>{owner}</span>
              </li>
            ))}
          </ol>
        </section>

        <section id="entrar" className={styles.entry}>
          <div className={styles.section}>
            <h2>¿Tu colegio ya usa Hisraa?</h2>
            <PortalEntryForm />
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <Image src="/brand/hisraa-horizontal-color.svg" alt="Hisraa" width={104} height={25} />
        <p>Gestión escolar para colegios de República Dominicana</p>
      </footer>
    </div>
  );
}
