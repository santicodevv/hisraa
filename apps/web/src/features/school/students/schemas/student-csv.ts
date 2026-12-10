import type { BulkStudentImportRow } from "@/lib/api/types";

export const STUDENT_CSV_HEADERS = [
  "studentCode",
  "firstName",
  "lastName",
  "birthDate",
  "sex",
  "nationality",
  "sigerdExternalId",
  "province",
  "municipality",
  "sector",
  "streetAddress",
] as const;

export const STUDENT_CSV_TEMPLATE = [
  STUDENT_CSV_HEADERS.join(","),
  "EST-2026-001,María,Pérez Gómez,2014-05-18,Female,Dominicana,SIG-000123,Santo Domingo,Santo Domingo Este,Ozama,Calle Central #14",
].join("\r\n");

export function buildStudentCsvTemplate(): string {
  return `\uFEFF${STUDENT_CSV_TEMPLATE}\r\n`;
}

export interface StudentCsvParseResult {
  rows: BulkStudentImportRow[];
  error: string | null;
}

const REQUIRED_HEADERS = ["studentcode", "firstname", "lastname", "birthdate"] as const;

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

  const headerIndex = new Map<string, number>();
  records[0].fields.forEach((rawHeader, index) => {
    const normalized = rawHeader.trim().toLowerCase();
    if (normalized) {
      headerIndex.set(normalized, index);
    }
  });

  const missingHeaders = REQUIRED_HEADERS.filter((header) => !headerIndex.has(header));
  if (missingHeaders.length > 0) {
    return {
      rows: [],
      error: `Faltan columnas obligatorias en el CSV: ${missingHeaders.join(", ")}.`,
    };
  }

  const readField = (fields: string[], key: string): string => {
    const index = headerIndex.get(key);
    return index === undefined ? "" : (fields[index] ?? "").trim();
  };

  const rows: BulkStudentImportRow[] = records.slice(1).map((record) => ({
    rowNumber: record.rowNumber,
    studentCode: readField(record.fields, "studentcode"),
    firstName: readField(record.fields, "firstname"),
    lastName: readField(record.fields, "lastname"),
    birthDate: readField(record.fields, "birthdate"),
    sigerdExternalId: normalizeOptional(readField(record.fields, "sigerdexternalid")),
    sex: normalizeOptional(readField(record.fields, "sex")),
    nationality: normalizeOptional(readField(record.fields, "nationality")),
    province: normalizeOptional(readField(record.fields, "province")),
    municipality: normalizeOptional(readField(record.fields, "municipality")),
    sector: normalizeOptional(readField(record.fields, "sector")),
    streetAddress: normalizeOptional(readField(record.fields, "streetaddress")),
  }));

  if (rows.length > 500) {
    return {
      rows: [],
      error: "El máximo permitido por lote es de 500 estudiantes.",
    };
  }

  return { rows, error: null };
}
