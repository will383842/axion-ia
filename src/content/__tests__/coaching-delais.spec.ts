import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { COACHING_DEFINITION_FR } from "../coaching-reference";
import { DELAI_AU_DEVIS_FR } from "../faits-reference";

const RACINE = join(__dirname, "..", "..", "..");
const FICHIERS = [
  "src/content/coaching-reference.ts",
  "src/app/[locale]/un-a-un/page.tsx",
  "src/app/[locale]/interventions/individuel/page.tsx",
  "src/app/[locale]/interventions/dirigeants/page.tsx",
  "src/content/coaching-1to1.ts",
  "src/content/intervention-detail-configs.ts",
  "src/content/interventions/un-a-un-cas-usage.ts",
  "src/content/intervention-documents-catalog.ts",
  "src/content/formations/skeletons.ts",
];

/** Retire les commentaires de ligne et de bloc : ils peuvent citer l'ancien texte. */
const sansCommentaires = (t: string) =>
  t
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((l) => !/^\s*\/\//.test(l))
    .join("\n");

describe("coaching : délai au devis, partout en France", () => {
  it.each(FICHIERS)("%s : aucun délai chiffré ni zone restreinte", (f) => {
    const t = sansCommentaires(readFileSync(join(RACINE, f), "utf8"));
    expect(t).not.toMatch(
      /sous\s*7\s*jours|7 jours|within 7 days|métropolitaine|metropolitan|en priorité/i,
    );
    expect(t).not.toMatch(/1 sem\.? min|1 week min|2 à 4 ?h/i);
  });

  it("la définition citable renvoie le délai au devis", () => {
    expect(COACHING_DEFINITION_FR).toContain(DELAI_AU_DEVIS_FR);
    expect(COACHING_DEFINITION_FR).not.toMatch(/7 jours/);
  });
});
