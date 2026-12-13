import { describe, expect, it } from "vitest";
import { buildStudentCsvTemplate, parseStudentCsvText, STUDENT_CSV_TEMPLATE } from "./student-csv";

describe("student-csv", () => {
  it("genera la plantilla con BOM UTF-8 y columnas esperadas", () => {
    const template = buildStudentCsvTemplate();
    expect(template.startsWith("\uFEFF")).toBe(true);
    expect(template).toContain(STUDENT_CSV_TEMPLATE);
    expect(template.split("\r\n")[0].replace(/^\uFEFF/, "")).toBe(
      "Código,Nombres,Apellidos,Fecha de nacimiento (AAAA-MM-DD),Sexo,Nacionalidad,ID SIGERD,Provincia,Municipio,Sector,Dirección",
    );

    const parsed = parseStudentCsvText(template);
    expect(parsed.error).toBeNull();
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]).toMatchObject({
      rowNumber: 2,
      studentCode: "EST-2026-001",
      firstName: "María",
      lastName: "Pérez Gómez",
      birthDate: "2014-05-18",
      sex: "Femenino",
      nationality: "Dominicana",
      sigerdExternalId: "SIG-000123",
      province: "Santo Domingo",
      municipality: "Santo Domingo Este",
      sector: "Ozama",
      streetAddress: "Calle Central #14",
    });
  });

  it("soporta delimitador punto y coma, encabezados case-insensitive y líneas vacías", () => {
    const csv = [
      "STUDENTCODE;FirstName;LASTNAME;BirthDate;Province",
      "",
      "EST-01;Juan;De la Cruz;2013-02-10;La Vega",
      "   ",
      "EST-02;Ana;Martínez;2014-11-03;",
    ].join("\n");

    const parsed = parseStudentCsvText(csv);
    expect(parsed.error).toBeNull();
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]).toMatchObject({
      rowNumber: 3,
      studentCode: "EST-01",
      firstName: "Juan",
      lastName: "De la Cruz",
      birthDate: "2013-02-10",
      province: "La Vega",
      municipality: null,
    });
    expect(parsed.rows[1]).toMatchObject({
      rowNumber: 5,
      studentCode: "EST-02",
      province: null,
    });
  });

  it("soporta comillas escapadas y comas dentro de campos", () => {
    const csv = [
      "studentCode,firstName,lastName,birthDate,streetAddress",
      'EST-03,"Carlos ""Carlitos""","Mejía, hijo",2015-01-20,"Av. Duarte, Edif. ""B"", Apto. 4"',
    ].join("\r\n");

    const parsed = parseStudentCsvText(csv);
    expect(parsed.error).toBeNull();
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]).toMatchObject({
      studentCode: "EST-03",
      firstName: 'Carlos "Carlitos"',
      lastName: "Mejía, hijo",
      streetAddress: 'Av. Duarte, Edif. "B", Apto. 4',
    });
  });

  it("reads Spanish headers regardless of accents, case and hints", () => {
    const csv = [
      "codigo;NOMBRES;apellidos;Fecha de Nacimiento;sexo;DIRECCION",
      "EST-04;Luis;Rosario;2012-09-01;Masculino;Calle 5",
    ].join("\n");

    const parsed = parseStudentCsvText(csv);
    expect(parsed.error).toBeNull();
    expect(parsed.rows[0]).toMatchObject({
      studentCode: "EST-04",
      firstName: "Luis",
      lastName: "Rosario",
      birthDate: "2012-09-01",
      sex: "Masculino",
      streetAddress: "Calle 5",
    });
  });

  it("reporta error si el archivo está vacío o faltan columnas obligatorias", () => {
    expect(parseStudentCsvText("   ").error).toContain("vacío");
    const missing = parseStudentCsvText("Código,Nombres\nEST-01,Ana").error;
    expect(missing).toContain("columnas obligatorias");
    expect(missing).toContain("Apellidos, Fecha de nacimiento (AAAA-MM-DD)");
  });
});
