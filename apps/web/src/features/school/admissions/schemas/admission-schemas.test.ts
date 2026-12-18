import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  acceptAdmissionSchema,
  admissionSchema,
  emptyAdmissionValues,
  filterAdmissions,
  getAdmissionDocumentProgress,
  rejectAdmissionSchema,
  selectAdmissionRequirements,
  summarizeAdmissions,
  toUpsertAdmissionRequest,
  type AdmissionApplicationDto,
  type DocumentRequirementDto,
} from "./admission-schemas";

function valid() {
  return {
    ...emptyAdmissionValues(randomUUID()),
    requestedGradeLevelId: randomUUID(),
    firstName: "Ana",
    lastName: "Pérez",
    birthDate: "2016-05-15",
    guardianFullName: "María Pérez",
    guardianRelationship: "Madre",
    guardianPhoneNumber: "809-555-0000",
  };
}
function requirement(over: Partial<DocumentRequirementDto>): DocumentRequirementDto {
  return {
    id: randomUUID(),
    documentTypeCode: "BIRTH",
    displayName: "Acta de nacimiento",
    scope: "Student",
    appliesToAdmissionType: "All",
    isMandatory: true,
    isActive: true,
    ...over,
  };
}

describe("admission-schemas", () => {
  it("acepta una solicitud completa", () => {
    expect(admissionSchema.safeParse(valid()).success).toBe(true);
  });

  it("exige año, grado, nombres y datos del tutor", () => {
    const result = admissionSchema.safeParse({
      ...valid(),
      academicYearId: "",
      requestedGradeLevelId: "",
      firstName: "A",
      guardianFullName: "",
      guardianRelationship: "",
    });
    expect(result.success).toBe(false);
    const paths = result.error?.issues.map((i) => i.path[0]);
    expect(paths).toEqual(
      expect.arrayContaining([
        "academicYearId",
        "requestedGradeLevelId",
        "firstName",
        "guardianFullName",
        "guardianRelationship",
      ]),
    );
  });

  it("requiere teléfono o correo del tutor", () => {
    const result = admissionSchema.safeParse({
      ...valid(),
      guardianPhoneNumber: "",
      guardianEmail: "",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain("teléfono o correo");
    expect(
      admissionSchema.safeParse({
        ...valid(),
        guardianPhoneNumber: "",
        guardianEmail: "tutor@example.com",
      }).success,
    ).toBe(true);
  });

  it("rechaza fechas anteriores a 1995, futuras o con correo inválido", () => {
    expect(admissionSchema.safeParse({ ...valid(), birthDate: "1994-12-31" }).success).toBe(false);
    const future = new Date(Date.now() + 86_400_000 * 2).toISOString().slice(0, 10);
    expect(admissionSchema.safeParse({ ...valid(), birthDate: future }).success).toBe(false);
    expect(admissionSchema.safeParse({ ...valid(), guardianEmail: "no-es-correo" }).success).toBe(
      false,
    );
  });

  it("valida código de aceptación y motivo de rechazo", () => {
    expect(acceptAdmissionSchema.safeParse({ studentCode: "ab" }).success).toBe(false);
    expect(acceptAdmissionSchema.safeParse({ studentCode: "EST-2026-001" }).success).toBe(true);
    expect(rejectAdmissionSchema.safeParse({ reason: "   no  " }).success).toBe(false);
    expect(rejectAdmissionSchema.safeParse({ reason: "Sin cupos disponibles" }).success).toBe(true);
  });

  it("construye el cuerpo sin TenantId y con vacíos como null", () => {
    const docId = randomUUID();
    const body = toUpsertAdmissionRequest({
      ...valid(),
      firstName: "  Ana ",
      sector: "  ",
      receivedRequirementIds: [docId, docId],
    });
    expect(body.firstName).toBe("Ana");
    expect(body.sector).toBeNull();
    expect(body.guardianEmail).toBeNull();
    expect(body.receivedRequirementIds).toEqual([docId]);
    expect(Object.keys(body)).not.toContain("tenantId");
  });

  it("solo ofrece requisitos activos de nuevo ingreso", () => {
    const keep = [
      requirement({ appliesToAdmissionType: "All" }),
      requirement({ appliesToAdmissionType: "NewAdmission" }),
    ];
    const skip = [
      requirement({ appliesToAdmissionType: "Returning" }),
      requirement({ appliesToAdmissionType: "Transfer" }),
      requirement({ isActive: false }),
    ];
    expect(selectAdmissionRequirements([...keep, ...skip])).toEqual(keep);
  });

  it("calcula documentos recibidos sin bloquear por obligatorios faltantes", () => {
    const a = requirement({ displayName: "Acta" });
    const b = requirement({ displayName: "Foto", isMandatory: false });
    const c = requirement({ displayName: "Vacunas" });
    expect(getAdmissionDocumentProgress([a.id], [a, b, c])).toEqual({
      received: 1,
      total: 3,
      missingMandatory: ["Vacunas"],
    });
  });

  it("filtra por estado y búsqueda sin acentos", () => {
    const base = { guardianFullName: "Luis Gómez", studentCode: null } as AdmissionApplicationDto;
    const rows = [
      { ...base, id: "1", status: "Pending", fullName: "Ana Pérez" },
      { ...base, id: "2", status: "Accepted", fullName: "José Núñez" },
    ] as AdmissionApplicationDto[];
    expect(filterAdmissions(rows, "", "Pending").map((r) => r.id)).toEqual(["1"]);
    expect(filterAdmissions(rows, "nunez", "all").map((r) => r.id)).toEqual(["2"]);
    expect(filterAdmissions(rows, "gomez", "all")).toHaveLength(2);
  });

  it("resume conteos por estado para la barra de filtros", () => {
    const rows = [
      { id: "1", status: "Pending" },
      { id: "2", status: "Pending" },
      { id: "3", status: "Accepted" },
      { id: "4", status: "Rejected" },
    ] as AdmissionApplicationDto[];
    expect(summarizeAdmissions(rows)).toEqual({
      Pending: 2,
      Accepted: 1,
      Rejected: 1,
      all: 4,
    });
  });
});
