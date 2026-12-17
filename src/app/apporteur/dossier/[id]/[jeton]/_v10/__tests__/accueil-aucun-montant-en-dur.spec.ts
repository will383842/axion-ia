// IMP-11 : aucun montant en euros écrit dans les sources de l'Accueil V10. Les montants de challenge viennent de la
// règle publiée (derrière `APPORTEUR_CHALLENGES_ESPACE_ENABLED`), ceux des versements de la base ; aucun chiffre
// de prime ni de cooptation ne doit être figé dans un texte ou un composant.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(__dirname, "..");
const FICHIERS = [
  ...readdirSync(join(RACINE, "accueil"))
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => join(RACINE, "accueil", f)),
  join(RACINE, "textes-v10", "accueil.ts"),
  join(RACINE, "VueAccueilV10.tsx"),
];

/** Les commentaires ne comptent pas : on lit le code et les textes. */
const sansCommentaires = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

describe("Accueil V10 : aucun montant ni délai figé dans les sources (IMP-11)", () => {
  it("la liste des fichiers lus n'est pas vide", () => {
    expect(FICHIERS.length).toBeGreaterThan(8);
  });
  for (const f of FICHIERS) {
    it(`${f.slice(RACINE.length + 1)} : aucun « 150 € », « 100 € », « 700 € »… écrit en dur`, () => {
      const code = sansCommentaires(readFileSync(f, "utf8"));
      expect(code).not.toMatch(/\d[\d\s\u202f\u00a0]*(?:€|&nbsp;€|euros)/);
      expect(code).not.toMatch(/le 5 du mois|non assujetti|Montants fictifs|3 fois le prix/i);
    });
  }
});
