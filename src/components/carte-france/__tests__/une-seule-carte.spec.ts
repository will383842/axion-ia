/**
 * UNE SEULE carte de France (décision de Williams) : tout dessin de la France métropolitaine du site reprend le fond
 * de la page apporteurs (`FOND_FRANCE_PATH`, terre `--color-pep-creme-abricot`, contour `--color-border`), les
 * itinéraires, membres ou repères se posant par-dessus. Ce garde refuse un second contour dessiné ailleurs et un
 * fond de carte qui reprendrait une autre couleur (dégradé, papier, pointillé, terracotta).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = resolve(import.meta.dirname, "../../../..");
const lire = (rel: string) => readFileSync(join(RACINE, rel), "utf8");

function sources(dossier: string, sortie: string[] = []): string[] {
  for (const nom of readdirSync(dossier)) {
    if (nom === "__tests__" || nom === "node_modules") continue;
    const p = join(dossier, nom);
    if (statSync(p).isDirectory()) sources(p, sortie);
    else if (/\.(tsx?|css)$/.test(nom) && !/\.(spec|test)\./.test(nom)) sortie.push(p);
  }
  return sortie;
}

const TOUS = sources(join(RACINE, "src")).map((f) => ({
  rel: relative(RACINE, f).replaceAll("\\", "/"),
  texte: readFileSync(f, "utf8"),
}));

describe("une seule carte de France", () => {
  it("le contour métropolitain n'existe qu'en un fichier : fond-france.ts", () => {
    const definitions = TOUS.filter((f) => /export const FOND_FRANCE_PATH\b/.test(f.texte));
    expect(definitions.map((f) => f.rel)).toEqual(["src/components/equipe/fond-france.ts"]);
    // Aucun second tracé de la France (l'ancien contour du Tour : constantes FRANCE / CORSE).
    const doubles = TOUS.filter((f) => /\bconst (FRANCE|CORSE)\s*=\s*\n?\s*"M\d/.test(f.texte));
    expect(doubles.map((f) => f.rel)).toEqual([]);
  });

  it("le Tour de France IA, le hub équipe et la fiche collaborateur dessinent ce même fond", () => {
    for (const rel of [
      "src/app/tour-france-ia/_composants/Visuels.tsx",
      "src/components/equipe/CarteFrance.tsx",
      "src/components/equipe/ReseauFiche.tsx",
      "src/components/equipe/HeroCollaborateur.tsx",
      "src/components/equipe/FicheWilliams.tsx",
      "src/components/equipe/visuels/PartoutEnFrance.tsx",
      "src/components/equipe/hub-maquette/CarteHub.tsx",
      "src/components/carte-france/CarteStyleApporteurs.tsx",
    ])
      expect(lire(rel), rel).toContain("FOND_FRANCE_PATH");
  });

  it("la terre est la même partout : abricot, contour de la charte, ni dégradé ni pointillé", () => {
    const tour = lire("src/app/tour-france-ia/tour.module.css");
    expect(tour).toMatch(/\.carteFond path \{[^}]*--color-pep-creme-abricot/);
    expect(lire("src/components/equipe/CarteFrance.tsx")).toContain(
      'fill="var(--color-pep-creme-abricot)"',
    );
    expect(lire("src/components/equipe/CarteFrance.tsx")).not.toMatch(/terracotta-soft/);
    expect(lire("src/components/equipe/fiche-v4-css.ts")).toMatch(
      /\.frl\{fill:var\(--color-pep-creme-abricot\);stroke:var\(--color-border\)/,
    );
    expect(lire("src/components/equipe/ReseauFiche.tsx")).not.toMatch(/<pattern|fiche-pts/);
    expect(lire("src/components/equipe/fiche-williams-css.ts")).toMatch(
      /\.fz\{fill:var\(--color-pep-creme-abricot\);stroke:var\(--color-border\)/,
    );
    expect(lire("src/components/equipe/visuels/PartoutEnFrance.tsx")).toContain(
      'fill="var(--color-pep-creme-abricot)"',
    );
    expect(lire("src/components/equipe/HeroCollaborateur.tsx")).toContain(
      'fill: "var(--color-pep-creme-abricot)"',
    );
    const hub = lire("src/components/equipe/hub-maquette/hub-maquette-css.ts");
    expect(hub).toMatch(/\.hubm \.fr-p \{\s*fill: var\(--color-pep-creme-abricot\)/);
    expect(hub).not.toMatch(/url\(#hm-fd\)/);
    expect(lire("src/components/equipe/hub-maquette/CarteHub.tsx")).not.toContain("hm-fd");
  });
});
