/**
 * Décision de Will : tout texte visible de l'espace apporteur v10 est en 18 px minimum.
 * Lit les SOURCES de chaque fichier _v10 (hors tests) et échoue dès qu'une classe de
 * taille inférieure à 18 px y apparaît.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(__dirname, "..");

function sources(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return nom === "__tests__" ? [] : sources(chemin);
    return /\.(tsx?|css)$/.test(nom) ? [chemin] : [];
  });
}

// Écrans d'accès sortis de `_v10` (lot 0-C1) : toujours soumis à la même règle.
const SORTIS_DE_V10 = [
  "LienDiscret.tsx",
  "LienEnvoye.tsx",
  "PasDeMessage.tsx",
  "textes-acces.ts",
].map((f) => join(RACINE, "..", "_communs", f));
const FICHIERS = [...sources(RACINE), ...SORTIS_DE_V10];

describe("espace apporteur v10 : corps 18 px minimum (sources)", () => {
  it("lit bien des fichiers", () => {
    expect(FICHIERS.length).toBeGreaterThan(10);
  });

  describe.each(FICHIERS.map((f) => [f.slice(RACINE.length + 1), f] as const))("%s", (_nom, f) => {
    const source = readFileSync(f, "utf8");

    it("aucune classe text-[Npx] sous 18 px", () => {
      const fautes = [...source.matchAll(/text-\[(\d+(?:\.\d+)?)px\]/g)]
        .filter((m) => Number(m[1]) < 18)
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
