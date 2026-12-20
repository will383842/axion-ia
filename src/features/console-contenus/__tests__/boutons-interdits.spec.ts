import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const DOSSIERS = ["src/app/[locale]/(console-contenus)", "src/features/console-contenus"] as const;

const TEXTES_INTERDITS = /Rattrap|Publier malgré|Relancer tous/i;
const IMPORTS_INTERDITS =
  /approveReviewMalgreReserves|approveReviewMalgreScore|bulkApproveReviews|retryAllFailed|rattrapage-publication/;
// Ce fichier-ci écrit les motifs ci-dessus : il ne se lit pas lui-même.
const MOI = "boutons-interdits.spec.ts";

function fichiers(dir: string): string[] {
  const sortie: string[] = [];
  for (const nom of readdirSync(dir)) {
    const chemin = join(dir, nom);
    if (statSync(chemin).isDirectory()) sortie.push(...fichiers(chemin));
    else if (/\.(tsx?|css)$/.test(nom) && nom !== MOI) sortie.push(chemin);
  }
  return sortie;
}

describe("console contenus : boutons et imports interdits", () => {
  const tous = DOSSIERS.flatMap((d) => fichiers(join(RACINE, d)));

  it("lit bien des fichiers (le test ne passe pas à vide)", () => {
    expect(tous.length).toBeGreaterThan(10);
  });

  it.each(tous.map((f) => [f.slice(RACINE.length + 1), f]))(
    "%s : ni texte interdit ni import interdit",
    (_nom, chemin) => {
      const src = readFileSync(chemin as string, "utf8");
      expect(src).not.toMatch(TEXTES_INTERDITS);
      expect(src).not.toMatch(IMPORTS_INTERDITS);
    },
  );
});
