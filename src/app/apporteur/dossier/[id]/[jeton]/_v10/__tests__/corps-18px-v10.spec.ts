/**
 * Décision de Will : tout texte visible de l'espace apporteur v10 est en 18 px minimum.
 * Lit les SOURCES de chaque fichier _v10 (hors tests) et échoue dès qu'une classe de
 * taille inférieure à 18 px y apparaît. Seule exception (remarque de Will, 30/12) : le menu de gauche
 * d'ordinateur, dans `CadreV10.tsx`, descend jusqu'à 14 px comme les autres menus ; `CadreV10.spec.tsx` tient
 * les 18 px sur la partie téléphone de ce même fichier.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { SORTIS_DE_V10 } from "../../../../../../../../tests/helpers/sortis-de-v10";

const RACINE = join(__dirname, "..");

function sources(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return nom === "__tests__" ? [] : sources(chemin);
    return /\.(tsx?|css)$/.test(nom) ? [chemin] : [];
  });
}

// Fichiers sortis de `_v10` : toujours soumis à la même règle.
const FICHIERS = [...sources(RACINE), ...SORTIS_DE_V10.map((f) => join(process.cwd(), f))];

describe("espace apporteur v10 : corps 18 px minimum (sources)", () => {
  it("lit bien des fichiers", () => {
    expect(FICHIERS.length).toBeGreaterThan(10);
  });

  describe.each(FICHIERS.map((f) => [f.slice(RACINE.length + 1), f] as const))("%s", (_nom, f) => {
    const source = readFileSync(f, "utf8");

    // Le menu d'ordinateur seulement : ce fichier, 14 px au moins.
    const plancher = f.endsWith("CadreV10.tsx") ? 14 : 18;

    it(`aucune classe text-[Npx] sous ${plancher} px`, () => {
      const fautes = [...source.matchAll(/text-\[(\d+(?:\.\d+)?)px\]/g)]
        .filter((m) => Number(m[1]) < plancher)
        .map((m) => m[0]);
      expect(fautes).toEqual([]);
    });

    it("aucune classe text-[Nrem] / text-[Nem] sous 18 px (1,125 rem)", () => {
      const fautes = [...source.matchAll(/text-\[(\d*\.?\d+)(rem|em)\]/g)]
        .filter((m) => Number(m[1]) * 16 < 18)
        .map((m) => m[0]);
      expect(fautes).toEqual([]);
    });

    it("aucune classe text-xs / text-sm / text-base", () => {
      expect(source).not.toMatch(/\btext-(xs|sm|base)\b/);
    });
  });
});
