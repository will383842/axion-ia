/**
 * IMAGES-153 — nous nous disons « entreprise française », jamais « start-up ». Les « startups » qui
 * parlent de clients (pluriel, slugs, noms de fichiers) restent permises.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const RACINES = [
  "private/image-bank",
  "docs/image-bank",
  "src/server/image-bank",
  "src/app/[locale]/galerie",
  "src/content/galerie",
  "scripts/image-bank",
];

/** « start-up », « start up », ou « une / notre / la startup » : la façon de nous désigner. */
const NOUS = /start[- ]up(?![s\p{L}])|\b(?:une|notre|la)\s+startup(?![s\p{L}])/iu;

function fichiers(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dossier, e.name);
    if (e.isDirectory())
      return e.name === "__tests__" && !p.includes("image-bank") ? [] : fichiers(p);
    // Les tests citent le mot à dessein ; les textes (fixtures comprises) sont lus.
    return /\.(?:ts|tsx|cjs|mjs|mts|json)$/.test(p) && !/\.spec\.tsx?$/.test(p) ? [p] : [];
  });
}

describe("« start-up » ne nous désigne nulle part dans les textes d'images", () => {
  it("la règle voit la faute, et laisse les clients", () => {
    for (const faute of ["une start-up française", "Start-up française", "notre startup"]) {
      expect(faute).toMatch(NOUS);
    }
    for (const permis of ["les startups", "pme-startups-grands-comptes", "/startup/i"]) {
      expect(permis).not.toMatch(NOUS);
    }
  });

  it.each(RACINES)("%s", (racine) => {
    const tous = fichiers(path.join(process.cwd(), racine));
    expect(tous.length).toBeGreaterThan(0);
    const fautifs = tous
      .filter((f) => NOUS.test(readFileSync(f, "utf8")))
      .map((f) => path.relative(process.cwd(), f));
    expect(fautifs).toEqual([]);
  });
});
