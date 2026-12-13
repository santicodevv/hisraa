import type { BulkStudentImportRow } from "@/lib/api/types";

type StudentCsvField = Exclude<keyof BulkStudentImportRow, "rowNumber">;

/**
 * CSV columns. Schools see Spanish headers; the API keeps English field names.
 * `aliases` keeps files made with the previous English template working.
 */
const STUDENT_CSV_COLUMNS: readonly {
  field: StudentCsvField;
  header: string;
  aliases: readonly string[];
  required?: boolean;
}[] = [
  { field: "studentCode", header: "Código", aliases: ["studentCode"], required: true },
  { field: "firstName", header: "Nombres", aliases: ["firstName", "Nombre"], required: true },
  { field: "lastName", header: "Apellidos", aliases: ["lastName", "Apellido"], required: true },
  {
    field: "birthDate",
    header: "Fecha de nacimiento (AAAA-MM-DD)",
    aliases: ["birthDate", "Fecha de nacimiento"],
    required: true,
  },
  { field: "sex", header: "Sexo", aliases: ["sex"] },
  { field: "nationality", header: "Nacionalidad", aliases: ["nationality"] },
  { field: "sigerdExternalId", header: "ID SIGERD", aliases: ["sigerdExternalId", "SIGERD"] },
  { field: "province", header: "Provincia", aliases: ["province"] },
  { field: "municipality", header: "Municipio", aliases: ["municipality"] },
  { field: "sector", header: "Sector", aliases: ["sector"] },
  { field: "streetAddress", header: "Dirección", aliases: ["streetAddress", "Direccion"] },
];

export const STUDENT_CSV_HEADERS = STUDENT_CSV_COLUMNS.map((column) => column.header);

export const STUDENT_CSV_TEMPLATE = [
  STUDENT_CSV_HEADERS.join(","),
  "EST-2026-001,María,Pérez Gómez,2014-05-18,Femenino,Dominicana,SIG-000123,Santo Domingo,Santo Domingo Este,Ozama,Calle Central #14",
].join("\r\n");

export function buildStudentCsvTemplate(): string {
  return `\uFEFF${STUDENT_CSV_TEMPLATE}\r\n`;
}

/** Case, accent, spacing and "(hint)" insensitive key for a header. */
function headerKey(header: string): string {
  return header
    .replace(/\(.*?\)/g, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const FIELD_BY_HEADER_KEY = new Map<string, StudentCsvField>(
  STUDENT_CSV_COLUMNS.flatMap((column) =>
    [column.header, ...column.aliases].map((name) => [headerKey(name), column.field] as const),
  ),
);

export interface StudentCsvParseResult {
  rows: BulkStudentImportRow[];
  error: string | null;
}

function detectDelimiter(headerLine: string): "," | ";" {
  let commaCount = 0;
  let semicolonCount = 0;
  let inQuotes = false;

  for (let i = 0; i < headerLine.length; i += 1) {
    const ch = headerLine[i];
    if (ch === '"') {
      if (inQuotes && headerLine[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes) {
      if (ch === ",") commaCount += 1;
      else if (ch === ";") semicolonCount += 1;
    }
  }

  return semicolonCount > commaCount ? ";" : ",";
}

function parseCsvRecords(
  input: string,
  delimiter: "," | ";",
): { rowNumber: number; fields: string[] }[] {
  const records: { rowNumber: number; fields: string[] }[] = [];
  let fields: string[] = [];
  let current = "";
  let inQuotes = false;
  let lineNumber = 1;
  let recordStartLine = 1;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === "\n") lineNumber += 1;
        current += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      fields.push(current);
      current = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && input[i + 1] === "\n") {
        i += 1;
      }
      fields.push(current);
      if (fields.some((cell) => cell.trim() !== "")) {
        records.push({ rowNumber: recordStartLine, fields });
      }
      fields = [];
      current = "";
      lineNumber += 1;
      recordStartLine = lineNumber;
    } else {
      current += ch;
    }
  }

  if (current.length > 0 || fields.length > 0) {
    fields.push(current);
    if (fields.some((cell) => cell.trim() !== "")) {
      records.push({ rowNumber: recordStartLine, fields });
    }
  }

  return records;
}

function normalizeOptional(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

export function parseStudentCsvText(rawText: string): StudentCsvParseResult {
  const cleaned = rawText.replace(/^\uFEFF/, "");
  const firstNonEmptyLine = cleaned.split(/\r?\n/).find((line) => line.trim().length > 0);

  if (!firstNonEmptyLine) {
    return { rows: [], error: "El archivo CSV está vacío." };
  }

  const delimiter = detectDelimiter(firstNonEmptyLine);
  const records = parseCsvRecords(cleaned, delimiter);

  if (records.length < 2) {
    return {
      rows: [],
      error: "El archivo debe contener la fila de encabezados y al menos un estudiante.",
    };
  }

  const fieldIndex = new Map<StudentCsvField, number>();
  records[0].fields.forEach((rawHeader, index) => {
    const field = FIELD_BY_HEADER_KEY.get(headerKey(rawHeader));
    if (field && !fieldIndex.has(field)) {
      fieldIndex.set(field, index);
    }
  });

  const missingHeaders = STUDENT_CSV_COLUMNS.filter(
    (column) => column.required && !fieldIndex.has(column.field),
  ).map((column) => column.header);
  if (missingHeaders.length > 0) {
    return {
      rows: [],
      error: `Faltan columnas obligatorias en el CSV: ${missingHeaders.join(", ")}.`,
    };
  }

  const readField = (fields: string[], field: StudentCsvField): string => {
    const index = fieldIndex.get(field);
    return index === undefined ? "" : (fields[index] ?? "").trim();
  };

  const rows: BulkStudentImportRow[] = records.slice(1).map((record) => ({
    rowNumber: record.rowNumber,
    studentCode: readField(record.fields, "studentCode"),
    firstName: readField(record.fields, "firstName"),
    lastName: readField(record.fields, "lastName"),
    birthDate: readField(record.fields, "birthDate"),
    sigerdExternalId: normalizeOptional(readField(record.fields, "sigerdExternalId")),
    sex: normalizeOptional(readField(record.fields, "sex")),
    nationality: normalizeOptional(readField(record.fields, "nationality")),
    province: normalizeOptional(readField(record.fields, "province")),
    municipality: normalizeOptional(readField(record.fields, "municipality")),
    sector: normalizeOptional(readField(record.fields, "sector")),
    streetAddress: normalizeOptional(readField(record.fields, "streetAddress")),
  }));

  if (rows.length > 500) {
    return {
      rows: [],
      error: "El máximo permitido por lote es de 500 estudiantes.",
    };
  }

  return { rows, error: null };
}
