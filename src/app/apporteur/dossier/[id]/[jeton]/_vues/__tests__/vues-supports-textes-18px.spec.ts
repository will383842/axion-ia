/**
 * Décision de Will (08/12) : textes de l'espace apporteur ≥ 18 px.
 * Refuse le retour d'une taille de texte < 18 px dans les vues « Mes supports »
 * et « Supports ». L'aperçu de la carte de visite (taille en `cqw`, carte
 * imprimée réduite) n'utilise pas de classe `text-[Npx]` et reste hors champ.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(__dirname, "..");

describe.each(["VueMesSupports.tsx", "VueSupports.tsx"])("%s : textes ≥ 18 px", (fichier) => {
  const source = readFileSync(join(DOSSIER, fichier), "utf8");

  it("n'a aucune classe text-[Npx] sous 18 px", () => {
    const fautes = [...source.matchAll(/text-\[(\d+(?:\.\d+)?)px\]/g)]
      .filter((m) => Number(m[1]) < 18)
      .map((m) => m[0]);
    expect(fautes).toEqual([]);
  });

  it("n'a aucune classe text-xs / text-sm / text-base", () => {
    expect(source).not.toMatch(/\btext-(xs|sm|base)\b/);
  });
});
