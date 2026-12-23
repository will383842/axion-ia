/**
 * Le catalogue pèse près de 2 Mo : il ne part JAMAIS dans le JavaScript du navigateur.
 * - les modules qui le lisent portent `server-only` (la construction casse si un composant client les importe) ;
 * - aucun fichier « use client » n'importe le catalogue, le chargeur ni la publication ;
 * - le JSON n'est importé que par le chargeur.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = path.resolve(__dirname, "../../../..");
const lire = (p: string) => readFileSync(path.join(RACINE, p), "utf8");

function fichiers(dossier: string, sortie: string[] = []): string[] {
  for (const nom of readdirSync(path.join(RACINE, dossier))) {
    const chemin = `${dossier}/${nom}`;
    if (statSync(path.join(RACINE, chemin)).isDirectory()) fichiers(chemin, sortie);
    else if (/\.(ts|tsx)$/.test(nom)) sortie.push(chemin);
  }
  return sortie;
}

const SOURCES = fichiers("src");
const estClient = (code: string) => /^\s*["']use client["']/m.test(code.slice(0, 400));

describe("le catalogue reste côté serveur", () => {
  it("le chargeur et la publication portent server-only", () => {
    for (const f of [
      "src/lib/cas-concrets/chargeur.ts",
      "src/lib/cas-concrets/chargeur-enrichis.ts",
      "src/lib/cas-concrets/publication.ts",
    ])
      expect(lire(f), f).toMatch(/^import "server-only";$/m);
  });

  it("seul le chargeur importe les fichiers du catalogue", () => {
    const importeurs = SOURCES.filter(
      (f) => !f.includes("__tests__") && /content\/cas-concrets\/[\w-]+\.json/.test(lire(f)),
    );
    expect(importeurs).toEqual(["src/lib/cas-concrets/chargeur.ts"]);
  });

  it("seul le chargeur des contenus enrichis importe les fichiers enrichis", () => {
    const importeurs = SOURCES.filter(
      (f) =>
        !f.includes("__tests__") && /require\([^)]*content\/cas-concrets\/enrichis\//.test(lire(f)),
    );
    expect(importeurs).toEqual(["src/lib/cas-concrets/chargeur-enrichis.ts"]);
  });

  it("aucun composant client n'importe le catalogue, le chargeur ni la publication", () => {
    const fautifs = SOURCES.filter((f) => {
      const code = lire(f);
      return (
        estClient(code) && /cas-concrets\/(chargeur|publication)|content\/cas-concrets\//.test(code)
      );
    });
    expect(fautifs).toEqual([]);
  });

  it("les pages des cas concrets 2027 n'ont aucun composant client", () => {
    const dossier = "src/app/[locale]/cas-concrets/_v2027";
    let pages: string[] = [];
    try {
      pages = fichiers(dossier);
    } catch {
      pages = [];
    }
    for (const f of pages) expect(estClient(lire(f)), f).toBe(false);
  });
});
