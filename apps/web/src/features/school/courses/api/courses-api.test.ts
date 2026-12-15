import { describe, expect, it } from "vitest";
import { courseDetailPath, courseListPath } from "./courses-api";

describe("rutas de cursos", () => {
  it("lista cursos del año abierto o de un año concreto sin tenantId", () => {
    expect(courseListPath()).toBe("/api/tenant/courses");
    expect(courseListPath("y1")).toBe("/api/tenant/courses?academicYearId=y1");
    expect(courseListPath()).not.toContain("tenant=");
  });
  it("consulta el detalle por sección", () => {
    expect(courseDetailPath("s 1")).toBe("/api/tenant/courses/s%201");
  });
});
