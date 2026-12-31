import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LandingPage } from "../components/landing-page";
import { average, completiveResult, SAMPLE_SUBJECTS } from "../lib/sample-report";
import { portalSlugSchema } from "../schemas/portal-entry-schema";

vi.mock("next/font/google", () => ({
  Gabarito: () => ({ variable: "font-display" }),
  IBM_Plex_Sans: () => ({ variable: "font-body" }),
}));

describe("entrada al portal del colegio", () => {
  it.each([
    ["colegio-a", "colegio-a"],
    ["  Colegio-A ", "colegio-a"],
    ["https://colegio-a.hisraa.com/students", "colegio-a"],
    ["colegio-a.localhost:3000", "colegio-a"],
  ])("acepta %j", (input, slug) => {
    expect(portalSlugSchema.parse(input)).toBe(slug);
  });

  it.each(["", "   ", "admin", "www.hisraa.com", "colegio san josé", "a@b", "-colegio"])(
    "rechaza %j con un solo mensaje",
    (input) => {
      const parsed = portalSlugSchema.safeParse(input);
      expect(parsed.success).toBe(false);
      expect(parsed.error?.issues).toHaveLength(1);
    },
  );
});

describe("boletín de ejemplo", () => {
  it("tiene una sola materia reprobada y finales exactas", () => {
    const finals = SAMPLE_SUBJECTS.map(({ scores }) => average(scores));
    expect(finals).toEqual([86, 66, 89, 81, 92, 96]);
  });

  it("aplica 50 % y 50 % en la completiva", () => {
    expect(completiveResult(66, 74)).toMatchObject({ result: 70, isPassing: true });
    expect(completiveResult(66, 72)).toMatchObject({ result: 69, isPassing: false });
  });
});

describe("página pública", () => {
  const html = renderToStaticMarkup(createElement(LandingPage));

  it("cada enlace interno apunta a una sección que existe", () => {
    const targets = [...html.matchAll(/href="#([^"]+)"/g)].map((match) => match[1]);
    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) expect(html).toContain(`id="${target}"`);
  });

  it("identifica los datos como ejemplo y no anuncia integraciones pendientes", () => {
    expect(html).toContain("Datos de ejemplo");
    expect(html).not.toMatch(/Moodle|SIGERD/);
  });
});
