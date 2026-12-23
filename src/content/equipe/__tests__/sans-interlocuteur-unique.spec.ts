/** [AU28] L'équipe suit le dossier : aucun texte ne promet une personne unique. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const SUPPORTS = "src/features/apporteurs-reseau/supports";

function sources(dossier: string): string[] {
  return readdirSync(join(RACINE, dossier)).flatMap((nom) => {
    const chemin = `${dossier}/${nom}`;
    if (nom === "__tests__") return [];
    if (statSync(join(RACINE, chemin)).isDirectory()) return sources(chemin);
    return /\.tsx?$/.test(nom) ? [chemin] : [];
  });
}

const FICHIERS = [
  "src/content/equipe/hub.ts",
  "src/lib/equipe/modeles-categorie.ts",
  ...sources(SUPPORTS),
];

const REFUSEES = /un\s+seul\s+interlocuteur|interlocuteur\s+unique|toujours\s+(la|le)\s+même/i;

describe("aucune promesse d'une personne unique", () => {
  it("les supports sont bien lus", () => {
    expect(FICHIERS).toContain(`${SUPPORTS}/fiches/formation.ts`);
  });

  it.each(FICHIERS)("%s", (fichier) => {
    expect(readFileSync(join(RACINE, fichier), "utf8")).not.toMatch(REFUSEES);
  });
});
