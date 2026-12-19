/** `page-existe.ts` (copie TS) reste d'accord avec le script du lot 5, et `ports-io` ne dépend plus de `scripts/`. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { pageExiste as pageExisteScript } from "../../../../../scripts/contenu/titres-2027-vers-ts.mjs";
import { pageExiste } from "./page-existe";

const CHEMINS = [
  "/fr",
  "/fr/",
  "/fr/a-propos",
  "/fr/secteurs/page-qui-n-existe-pas",
  "/fr/secteurs/btp_immobilier",
  "/fr/secteurs/comptabilite_finance",
  "/fr/implementation/par-fonction/service-client",
  "/fr/glossaire/intelligence-artificielle",
  "/fr/implementation/par-fonction/inconnue",
  "/fr/glossaire/terme-qui-n-existe-pas",
  "/fr/chemin/qui/n-existe/pas",
];

describe("pageExiste (copie TS) : parité avec le script du lot 5", () => {
  for (const c of CHEMINS) {
    it(c, () => {
      expect(pageExiste(c)).toBe(pageExisteScript(c) === true);
    });
  }
  it("secteur, fonction et glossaire réels existent", () => {
    expect(pageExiste("/fr/secteurs/btp_immobilier")).toBe(true);
    expect(pageExiste("/fr/implementation/par-fonction/service-client")).toBe(true);
    expect(pageExiste("/fr/glossaire/intelligence-artificielle")).toBe(true);
  });
  it("la racine existe, un chemin absent non", () => {
    expect(pageExiste("/fr")).toBe(true);
    expect(pageExiste("/fr/chemin/qui/n-existe/pas")).toBe(false);
  });
});

describe("ports-io ne dépend d'aucun fichier de scripts/ (Dockerfile.worker ne le copie pas)", () => {
  for (const f of ["ports-io.ts", "page-existe.ts"]) {
    it(`${f} : aucun import vers scripts/`, () => {
      const src = readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
      expect(src).not.toMatch(/from\s+["'][^"']*scripts\//);
      expect(src).not.toMatch(/import\(\s*["'][^"']*scripts\//);
    });
  }
});
