"use client";

import { useState } from "react";

export const ROLES = [
  {
    name: "Dirección",
    summary: "Ve el colegio completo y gestiona toda la información académica.",
    tasks: [
      "Consulta todos los cursos, la asistencia y las notas publicadas",
      "Define la nota mínima y las reglas de evaluación",
      "Decide qué puede ver y hacer cada rol",
    ],
  },
  {
    name: "Coordinación",
    summary: "Deja el año listo antes de que entre el primer estudiante.",
    tasks: [
      "Crea años escolares, grados, secciones y materias",
      "Asigna qué docente da cada materia en cada curso",
      "Cambia un docente a mitad de año sin perder lo registrado",
    ],
  },
  {
    name: "Secretaría",
    summary: "Lleva las inscripciones y los expedientes sin carpetas sueltas.",
    tasks: [
      "Recibe solicitudes de nuevo ingreso y reinscripciones",
      "Controla qué documentos entregó cada estudiante",
      "Ubica a los inscritos en su curso según los cupos",
    ],
  },
  {
    name: "Docentes",
    summary: "Entran directo a sus cursos y ven solo lo que les toca.",
    tasks: [
      "Pasan lista por materia y por fecha",
      "Registran las notas de sus propias materias",
      "Si son tutores, revisan el boletín y deciden la promoción",
    ],
  },
] as const;

export function useRoleExplorer() {
  const [selected, setSelected] = useState(0);
  return { selected, setSelected, role: ROLES[selected] ?? ROLES[0] };
}
