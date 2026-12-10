import { describe, expect, it } from "vitest";
import {
  institutionProfileSchema,
  toInstitutionProfileFormValues,
  toUpdateInstitutionProfileRequest,
} from "./settings-profile-schemas";

describe("esquema de perfil del colegio", () => {
  it("acepta datos válidos con campos opcionales vacíos", () => {
    const parsed = institutionProfileSchema.safeParse({
      name: "Colegio San Juan",
      contactEmail: "",
      phone: "",
      address: "",
    });
    expect(parsed.success).toBe(true);
  });

  it("rechaza nombre corto y correo inválido", () => {
    expect(
      institutionProfileSchema.safeParse({
        name: "AB",
        contactEmail: "info@colegio.edu.do",
        phone: "",
        address: "",
      }).success,
    ).toBe(false);

    expect(
      institutionProfileSchema.safeParse({
        name: "Colegio San Juan",
        contactEmail: "correo-invalido",
        phone: "",
        address: "",
      }).success,
    ).toBe(false);
  });

  it("convierte cadenas vacías a null y conserva la versión al enviar", () => {
    const payload = toUpdateInstitutionProfileRequest(
      {
        name: "  Colegio San Juan  ",
        contactEmail: "  ",
        phone: " 809-555-0100 ",
        address: "",
      },
      7,
    );
    expect(payload).toEqual({
      name: "Colegio San Juan",
      contactEmail: null,
      phone: "809-555-0100",
      address: null,
      version: 7,
    });
  });

  it("mapea el DTO inicial al formulario", () => {
    expect(
      toInstitutionProfileFormValues({
        name: "Colegio A",
        slug: "colegio-a",
        contactEmail: null,
        phone: "809-555-0100",
        address: null,
        version: 3,
      }),
    ).toEqual({
      name: "Colegio A",
      contactEmail: "",
      phone: "809-555-0100",
      address: "",
    });
  });
});
