"use client";

import { useState } from "react";

export const ATTENDANCE_OPTIONS = ["Presente", "Ausente", "Tardanza", "Excusa"] as const;
const STUDENTS = ["Camila Rosario", "Diego Peña", "Lucía Marte"];

export function useAttendanceDemo() {
  const [marks, setMarks] = useState([0, 2, 0]);
  const mark = (student: number, option: number) =>
    setMarks((current) => current.map((value, index) => (index === student ? option : value)));
  return { rows: STUDENTS.map((name, index) => ({ name, option: marks[index] ?? 0 })), mark };
}
