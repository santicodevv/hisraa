import { describe, expect, it } from "vitest";
import { resolveStudentProfileTab, studentProfileTabHref } from "./student-navigation";

describe("pestañas del expediente", () => {
  it.each(["summary", "guardians", "enrollments", "documents"] as const)(
    "respeta el enlace directo a %s",
    (tab) => expect(resolveStudentProfileTab(tab)).toBe(tab),
  );

  it.each([null, "", "unknown", "__proto__"])("usa Resumen para una pestaña no válida: %s", (tab) =>
    expect(resolveStudentProfileTab(tab)).toBe("summary"),
  );

  it("cambia sólo la pestaña conservando retorno, búsqueda, parámetros repetidos y fragmento", () => {
    const href = studentProfileTabHref(
      "/students/student-id",
      "?returnTo=%2Fstudents%3Fq%3Dnombre%26status%3Dactive%26page%3D2&tab=summary&tag=a&tag=b",
      "guardians",
      "#details",
    );
    const url = new URL(href, "http://school.localhost:3000");
    expect(url.pathname).toBe("/students/student-id");
    expect(url.searchParams.get("tab")).toBe("guardians");
    expect(url.searchParams.get("returnTo")).toBe("/students?q=nombre&status=active&page=2");
    expect(url.searchParams.getAll("tag")).toEqual(["a", "b"]);
    expect(url.hash).toBe("#details");
  });

  it("resuelve nuevamente cada URL al recorrer historial sin fijar la selección anterior", () => {
    const urls = ["?tab=summary", "?tab=guardians", "?tab=enrollments", "?tab=guardians"];
    expect(
      urls.map((search) => resolveStudentProfileTab(new URLSearchParams(search).get("tab"))),
    ).toEqual(["summary", "guardians", "enrollments", "guardians"]);
  });
});
