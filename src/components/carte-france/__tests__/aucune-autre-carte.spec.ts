// Garde : UNE seule carte de France dans `src`. Tout fichier qui dessine `FOND_FRANCE_PATH` (la silhouette)
// doit être le composant central ou figurer dans la liste blanche ci-dessous, avec sa raison.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(process.cwd(), "src");

/** Fichiers autorisés à nommer FOND_FRANCE_PATH, et pourquoi. */
const LISTE_BLANCHE: Readonly<Record<string, string>> = {
  "components/carte-france/CarteFranceUnique.tsx":
    "le composant central : seul dessin de la silhouette",
  "components/equipe/fond-france.ts":
    "la donnée (tracé généré par tools/equipe/generer-fond-france.mjs)",
  "components/equipe/HeroCollaborateur.tsx":
    "petite silhouette décorative (étiquette « Siège · Grenoble » du hero), pas une carte",
  "lib/images/socle/TrameFrance.tsx": "images Open Graph et PDF (rendu satori), hors page web",
};

function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return nom === "__tests__" ? [] : fichiers(chemin);
    return /\.(ts|tsx)$/.test(nom) && !/\.(spec|test)\./.test(nom) ? [chemin] : [];
  });
}

describe("une seule carte de France", () => {
  const dessinateurs = fichiers(RACINE)
    .filter((f) => readFileSync(f, "utf8").includes("FOND_FRANCE_PATH"))
    .map((f) => relative(RACINE, f).split("\\").join("/"));

  it("aucun fichier hors liste blanche ne dessine FOND_FRANCE_PATH", () => {
    const intrus = dessinateurs.filter((f) => !(f in LISTE_BLANCHE));
    expect(
      intrus,
      `Utiliser CarteFranceUnique (components/carte-france) au lieu de : ${intrus.join(", ")}`,
    ).toEqual([]);
  });

  it("aucune page n'affiche la France par une image (`carte-france-fond.svg`), ni par un autre tracé de page", () => {
    const intrus = fichiers(RACINE)
      .map((f) => relative(RACINE, f).split("\\").join("/"))
      .filter((f) => !f.startsWith("app/tour-france-ia/"))
      .filter((f) =>
        /carte-france-fond|CONTOUR_METROPOLE/.test(readFileSync(join(RACINE, f), "utf8")),
      );
    expect(intrus).toEqual([]);
  });

  it("la liste blanche ne garde pas de fichier qui n'en a plus besoin", () => {
    const perimes = Object.keys(LISTE_BLANCHE).filter((f) => !dessinateurs.includes(f));
    expect(perimes).toEqual([]);
  });
});
