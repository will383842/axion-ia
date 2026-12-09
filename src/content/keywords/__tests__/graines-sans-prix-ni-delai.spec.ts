/**
 * Corrections 09/12/2026 (fiche corr-graines) — les graines de mots-clés ne portent
 * ni prix ni délai chiffré. Données dormantes (seul `keyword` est lu), mais un
 * générateur peut les rallumer : elles ne doivent pas rouvrir d'anciens prix.
 * Faits : R2 (aucun montant), R8/R9 (aucun délai chiffré), R15 (séparateur « · »).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "src/content/keywords");

const FICHIERS = [
  "g1-audit.ts",
  "g2-interventions.ts",
  "g2n-formations-v2.ts",
  "g3-implementation-codage.ts",
  "g3b-web-digital-augmente.ts",
  "g3g-implementation-existant-neuf.ts",
  "g3h-sites-saas-clusters.ts",
  "g4-aeo.ts",
  "g5-comparatifs-partenaires.ts",
  "g6-sectoriels-coaching.ts",
  "g7a-secteurs-tertiaire.ts",
  "g7b-secteurs-industrie.ts",
  "g7c-secteurs-conso-culture.ts",
  "g8-audiences-manquantes.ts",
  "h-notoriete.ts",
  "i-geo.ts",
  "j-presse.ts",
  "m-positionnements.ts",
  "x-supplements.ts",
];

const PRIX =
  /\d[\d   .,]*(?:à|-|–)?[\d   .,]*\s?(?:k\s?€|€|euros?|k euros)|à partir de\s*\d|\d\s?k\b/i;
const DELAI =
  /(?:\b(?:sous|en|dès|d'ici|sur|pendant)\s+(?:\d|une?\s|deux\s|trois\s|quatre\s|six\s)|demi-journée|\b\d+\s*(?:à|-|–)?\s*\d*\s*(?:semaines?|jours?|mois)\b|\bJ\+\d|\b48\s?h\b|\b24\s?h\b|\b72\s?h\b|1er mois|2e mois|1re semaine)/i;
const UNITE_MAUVAISE = /€|^(semaines?|mois|jours?|journée|semestre)$/i;

const CHAINE = String.raw`"(?:[^"\\]|\\.)*"`;

/** Toutes les valeurs de texte portées par une clé, dans le fichier. */
function valeurs(source: string, cle: string): string[] {
  const re = new RegExp(`\\b${cle}:\\s*(${CHAINE})`, "g");
  return [...source.matchAll(re)].map((m) => JSON.parse(m[1] ?? '""') as string);
}

describe("graines de mots-clés : aucun prix, aucun délai chiffré", () => {
  it("la liste couvre tous les fichiers de graines du dossier", () => {
    const presents = readdirSync(DOSSIER).filter((f) => /^[a-z0-9-]+\.ts$/.test(f));
    for (const f of FICHIERS) expect(presents).toContain(f);
  });

  describe.each(FICHIERS)("%s", (fichier) => {
    const source = readFileSync(join(DOSSIER, fichier), "utf8");

    it("aucun champ `delai` (donnée de délai chiffrée)", () => {
      expect(valeurs(source, "delai")).toEqual([]);
    });

    it("`resultat`, h1, titre, description : ni prix ni délai", () => {
      const fautifs = ["resultat", "h1", "metaTitle", "metaDescription"].flatMap((cle) =>
        valeurs(source, cle).filter((v) => PRIX.test(v) || DELAI.test(v)),
      );
      expect(fautifs).toEqual([]);
    });

    it("titres H2 : ni prix ni délai", () => {
      const blocs = [...source.matchAll(/h2Variants:\s*\[([\s\S]*?)\]/g)].map((m) => m[1] ?? "");
      const lignes = blocs.flatMap((b) =>
        [...b.matchAll(new RegExp(CHAINE, "g"))].map((m) => JSON.parse(m[0] ?? '""') as string),
      );
      expect(lignes.filter((v) => PRIX.test(v) || DELAI.test(v))).toEqual([]);
    });

    it("`unite` ne désigne ni un prix ni une durée de mise en place", () => {
      expect(valeurs(source, "unite").filter((v) => UNITE_MAUVAISE.test(v))).toEqual([]);
    });

    it("titres : un seul séparateur « · » devant « Axion-IA.com »", () => {
      const titres = valeurs(source, "metaTitle");
      expect(titres.filter((t) => /\s[—|]\s*Axion-IA/.test(t))).toEqual([]);
    });
  });
});
