import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 🔴 À 390 px, 13 écrans de la console content-gen débordaient en largeur : le `.sr-only` de la
 * colonne « Actions » est en `position: absolute` ; sans ancêtre positionné il échappe au
 * `overflow-x: auto` du tableau et élargit toute la page. Le conteneur doit être positionné.
 */
describe("conteneur de tableau d'administration", () => {
  const css = readFileSync(join(process.cwd(), "src/app/admin.css"), "utf8");
  const bloc = /\.admin-table-wrapper\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";

  it("défile horizontalement ET contient ses éléments absolus", () => {
    expect(bloc).toMatch(/overflow-x:\s*auto/);
    expect(bloc).toMatch(/position:\s*relative/);
  });

  it("la primitive AdminTable porte aussi `relative`", () => {
    const tsx = readFileSync(join(process.cwd(), "src/components/admin/ui/AdminTable.tsx"), "utf8");
    expect(tsx).toMatch(/admin-table-wrapper relative w-full overflow-x-auto/);
  });
});
