import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(path) : path.endsWith(".tsx") ? [path] : [];
  });
}

describe("inventario de controles de fecha", () => {
  it("todas las fechas usan la primitiva propia en vez de input nativo", () => {
    const root = join(process.cwd(), "src");
    const nativeDates: string[] = [];
    for (const path of sourceFiles(root)) {
      const source = ts.createSourceFile(
        path,
        readFileSync(path, "utf8"),
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TSX,
      );
      function visit(node: ts.Node) {
        if (
          (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
          ["input", "Input"].includes(node.tagName.getText(source))
        ) {
          const type = node.attributes.properties.find(
            (attribute) =>
              ts.isJsxAttribute(attribute) && attribute.name.getText(source) === "type",
          );
          if (type && ts.isJsxAttribute(type) && type.initializer) {
            function inspect(value: ts.Node) {
              if (ts.isStringLiteral(value) && ["date", "datetime-local"].includes(value.text)) {
                const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
                nativeDates.push(`${relative(root, path)}:${line}`);
              }
              ts.forEachChild(value, inspect);
            }
            inspect(type.initializer);
          }
        }
        ts.forEachChild(node, visit);
      }
      visit(source);
    }
    expect(nativeDates).toEqual([]);
  });
});
