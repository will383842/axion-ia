/**
 * K10 : AVANT toute écriture, les lecteurs existants de `SeoOpportunite` ignorent le détecteur « m ».
 * (Fenêtre « deux conteneurs » : un ancien lecteur ne doit jamais rendre une correction comme une piste.)
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const RACINE = path.resolve(__dirname, "../../../../..");
const lire = (f: string) => readFileSync(path.join(RACINE, f), "utf8");

describe("compatibilité du détecteur « m »", () => {
  it.each([
    "src/server/seo-pilotage/rapport-donnees.ts",
    "src/server/seo-pilotage/ecran/lecture.ts",
    "src/server/seo-pilotage/lecture-unique/opportunites-valeur.ts",
  ])("%s ne lit les pistes que par `lirePistesOuvertes`, qui écarte « m »", (f) => {
    // Le filtre lui-même est joué dans `opportunites/__tests__/jamais-affichees.spec.ts`.
    expect(lire(f)).toMatch(/await lirePistesOuvertes\(/);
    expect(lire(f)).not.toMatch(/seoOpportunite\s*\./);
  });
  it("proposer-tache ne lit que details.action === « titre_meta » ; maj-propositions filtre e/a", () => {
    expect(lire("src/server/seo-pilotage/actions/proposer-tache.ts")).toMatch(
      /action === "titre_meta"/,
    );
    expect(lire("src/server/seo-pilotage/maj-propositions/lecture.ts")).toMatch(
      /detecteur:\s*\{\s*in:\s*\["e",\s*"a"\]\s*\}/,
    );
  });
});
