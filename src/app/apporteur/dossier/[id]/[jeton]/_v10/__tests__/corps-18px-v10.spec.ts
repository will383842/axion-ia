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

const FICHIERS = sources(RACINE);

/**
 * Seule exception : la barre du bas du téléphone (P0-3 du jury v5, plan IMP-10). Cinq cases égales à 360 px ne
 * portent « Commissions » qu'en Manrope 600 de 12 à 13 px, `nowrap` ; en 18 px « Accueil » sortait de l'écran.
 * Tout autre texte du cadre reste à 18 px.
 */
const BARRE_DU_BAS = new Set(["text-[13px]", "text-[12px]"]);

describe("espace apporteur v10 : corps 18 px minimum (sources)", () => {
  it("lit bien des fichiers", () => {
    expect(FICHIERS.length).toBeGreaterThan(10);
  });

  describe.each(FICHIERS.map((f) => [f.slice(RACINE.length + 1), f] as const))("%s", (_nom, f) => {
    const source = readFileSync(f, "utf8");

    it("aucune classe text-[Npx] sous 18 px", () => {
      const fautes = [...source.matchAll(/text-\[(\d+(?:\.\d+)?)px\]/g)]
        .filter((m) => Number(m[1]) < 18)
        .map((m) => m[0])
        .filter((c) => !(f.endsWith("CadreV10.tsx") && BARRE_DU_BAS.has(c)));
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
