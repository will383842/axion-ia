import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// `textes-declaration.ts` est lu par un composant navigateur : le module de libellés ne doit
// importer AUCUN module (sinon `regle-attribution` → `node:crypto` casse le build webpack).
describe("declaration-libelles : module pur", () => {
  it("n'a aucun import", () => {
    const src = readFileSync(join(__dirname, "..", "declaration-libelles.ts"), "utf8");
    expect(src).not.toMatch(/^\s*import\s/m);
  });
  it("textes-declaration ne tire pas declaration-regles", () => {
    const src = readFileSync(
      join(process.cwd(), "src/app/apporteur/dossier/[id]/[jeton]/textes-declaration.ts"),
      "utf8",
    );
    expect(src).not.toMatch(/declaration-regles/);
  });
});
