// @vitest-environment node
/**
 * Une vignette (`-thumb.webp`) a les proportions de son image. Les écarts restants sont nommés :
 * toute nouvelle vignette fausse rougit, et une vignette réparée doit sortir de la liste.
 */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "public/images");

const ECARTS_CONNUS = [
  // Fiches du semis, sans original : l'image principale est rognée (décor seulement).
  "axion-ia-cerveau-ia-analyse-donnees-60-min-a-4-min-carre",
  "axion-ia-gain-productivite-45-pourcent-bureau-implementation-ia-banniere",
  // Hors semis : doublons d'autres visuels, vignette entière.
  "axion-ia-audit-ia-analyse-processus-entreprise-consultant-banniere",
  "axion-ia-audit-ia-cartographie-outils-existants-systeme-information-banniere",
  "axion-ia-audit-ia-evaluation-maturite-digitale-entreprise-banniere",
  "axion-ia-audit-ia-identification-gains-potentiels-automatisation-banniere",
  "axion-ia-catalogue-services-ia-b2b-consulting-formation-france-banniere",
  "axion-ia-methode-intervention-sur-mesure-objectifs-mesurables-banniere",
  "axion-ia-personnalisation-temps-reel-visiteurs-experience-unique-ia-banniere",
];

describe("proportions des vignettes de public/images", () => {
  it("chaque vignette a les proportions de son image, sauf les écarts connus", async () => {
    const slugs = readdirSync(DOSSIER)
      .filter((f) => f.endsWith("-thumb.webp"))
      .map((f) => f.replace(/-thumb\.webp$/, ""))
      .filter((s) => existsSync(join(DOSSIER, `${s}.webp`)));
    expect(slugs.length).toBeGreaterThan(250);
    const ratio = async (f: string) => {
      const m = await sharp(join(DOSSIER, f)).metadata();
      return m.width! / m.height!;
    };
    const faux = await Promise.all(
      slugs.map(async (s) => {
        const ecart = (await ratio(`${s}-thumb.webp`)) / (await ratio(`${s}.webp`)) - 1;
        return Math.abs(ecart) >= 0.02 ? s : null;
      }),
    );
    expect(faux.filter((s) => s !== null).sort()).toEqual([...ECARTS_CONNUS].sort());
  });
});
