import { z } from "zod";
export const finalPublicationSchema = z
  .object({
    isRectification: z.boolean(),
    correctionReason: z.string().trim().max(400, "El motivo no puede exceder 400 caracteres."),
  })
  .superRefine((value, context) => {
    if (value.isRectification && value.correctionReason.length < 10)
      context.addIssue({
        code: "custom",
        path: ["correctionReason"],
        message: "Explica la rectificación con al menos 10 caracteres.",
      });
  });
export type FinalPublicationValues = z.infer<typeof finalPublicationSchema>;
