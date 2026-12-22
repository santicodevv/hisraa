"use client";
import { useEffect } from "react";
import { Controller, useWatch } from "react-hook-form";
import { useTechnicalAvailability } from "../../technical-tracks/hooks/use-technical-availability";
import { isTechnicalGrade } from "../../technical-tracks/schemas/technical-enrollment-schemas";
import {
  TechnicalTrackSelect,
  technicalAvailabilityHint,
} from "../../technical-tracks/components/technical-track-select";
import { useTechnicalHidden, useTechnicalWritable } from "../../modules/technical-module-context";
import type { ReturnTypeOfStudents } from "../hooks/use-students-workspace";
import { StudentFormField } from "./student-form-field";

/**
 * Campo «Técnica» del formulario de matrícula. Solo aparece con el módulo vigente y cuando el
 * grado de la sección elegida es Técnico-Profesional; en cualquier otro caso no renderiza nada.
 */
export function EnrollTechnicalField({ state: s }: { state: ReturnTypeOfStudents }) {
  const hidden = useTechnicalHidden();
  const writable = useTechnicalWritable();
  const { control, setValue } = s.enrollForm;
  const sectionId = useWatch({ control, name: "sectionId" });
  const section = s.availableSections.find((item) => item.sectionId === sectionId);
  const enabled = !hidden && writable && s.canReadEnrollments;
  const availability = useTechnicalAvailability({
    enabled,
    academicYearId: section?.academicYearId,
    gradeLevelId: section?.gradeLevelId,
  });
  const technical = enabled && isTechnicalGrade(section?.gradeModality, availability.items);

  // La técnica elegida pertenece a una sección: al cambiarla, o si deja de ser técnica, se limpia.
  useEffect(() => {
    setValue("technicalTrackId", "");
  }, [sectionId, technical, setValue]);

  if (!technical) return null;
  return (
    <div className="animate-fade-in-up">
      <StudentFormField
        id="enrollment-technical"
        label="Técnica"
        hint={technicalAvailabilityHint(availability.status)}
      >
        <Controller
          name="technicalTrackId"
          control={control}
          render={({ field }) => (
            <TechnicalTrackSelect
              id="enrollment-technical"
              value={field.value ?? ""}
              onValueChange={field.onChange}
              availability={availability}
              disabled={s.isPending}
              ariaDescribedBy="enrollment-technical-hint"
            />
          )}
        />
      </StudentFormField>
    </div>
  );
}
