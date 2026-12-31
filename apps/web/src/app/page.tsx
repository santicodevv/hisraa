import type { Metadata } from "next";
import { LandingPage } from "@/features/landing/components/landing-page";

const title = "Hisraa: gestión escolar para colegios dominicanos";
const description =
  "Inscripciones, cursos, asistencia, calificaciones y boletines en una sola plataforma web para colegios de República Dominicana.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: "website", locale: "es_DO", siteName: "Hisraa" },
};

export default function PublicHomePage() {
  return <LandingPage />;
}
