import { z } from "zod";
export interface SectionTutorDto {
  id: string;
  sectionId: string;
  tutorMembershipId: string;
  tutorDisplayName: string;
  tutorEmail: string;
}
export const assignSectionTutorSchema = z.object({
  teacherMembershipId: z.string().uuid("Selecciona un docente activo de la institución."),
});
export type AssignSectionTutorValues = z.infer<typeof assignSectionTutorSchema>;
