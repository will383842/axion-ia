/**
 * Images de galerie réparées (défaut M2 de la répétition générale, #4482) : la conversion en 16:9
 * coupait le texte au bord. Le fichier principal doit montrer TOUT ce que montre la vignette,
 * centré sur un canevas 1920 × 1080 (dimensions déclarées), avec des marges unies.
 * Quatre visuels n'ont pas un bord uni : des marges s'y verraient. Leur fichier principal est
 * le visuel entier à son format d'origine (4:3), sans marge.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

const DOSSIER = path.join(process.cwd(), "public/images");
const LARGEUR = 1920;
const HAUTEUR = 1080;

/** slug → taille du visuel entier posé au centre du canevas. */
const REPAREES: ReadonlyArray<readonly [string, number, number]> = [
  ["axion-ia-architecture-groupe-international-consolidation-financiere-rh-banniere", 1080, 1080],
  ["axion-ia-recrutement-ia-8-semaines-a-3-semaines-80-pourcent-automatise-banniere", 1440, 1080],
  ["axion-ia-audit-ia-analyse-processus-entreprise-consultant-banniere", 1774, 887],
  ["axion-ia-audit-ia-cartographie-outils-existants-systeme-information-banniere", 1774, 887],
  ["axion-ia-audit-ia-evaluation-maturite-digitale-entreprise-banniere", 1774, 887],
  ["axion-ia-audit-ia-identification-gains-potentiels-automatisation-banniere", 1774, 887],
  ["axion-ia-catalogue-services-ia-b2b-consulting-formation-france-banniere", 1774, 887],
  ["axion-ia-methode-intervention-sur-mesure-objectifs-mesurables-banniere", 1774, 887],
  ["axion-ia-crm-scoring-contacts-action-automatique-bon-moment-banniere", 1080, 1080],
  ["axion-ia-dispatch-interventions-carte-technicien-bon-endroit-ia-banniere", 1080, 1080],
  ["axion-ia-personnalisation-temps-reel-2847-visiteurs-experience-unique-ia-banniere", 1536, 1024],
  ["axion-ia-prevision-tresorerie-90-jours-zero-saisie-zero-surprise-banniere", 1440, 1080],
  ["axion-ia-veille-concurrentielle-847-sources-12-signaux-ia-banniere", 1080, 1080],
];

/** slug → dimensions du fichier principal, sans marge. */
const FORMAT_ORIGINE: ReadonlyArray<readonly [string, number, number]> = [
  ["axion-ia-rapport-performance-hebdomadaire-automatique-lundi-matin-banniere", 1448, 1086],
  ["axion-ia-analyse-contrat-clauses-risque-68-pages-2-minutes-ia-banniere", 1448, 1086],
  ["axion-ia-tampon-validation-encre-terracotta-automatisation-documents-banniere", 1448, 1086],
  ["axion-ia-gestion-factures-comptabilite-capture-extraction-validation-ia-banniere", 1448, 1086],
];

/** slug, dimensions du fichier, dimensions du visuel dans le fichier. */
const CAS = [
  ...REPAREES.map(([slug, l, h]) => [slug, LARGEUR, HAUTEUR, l, h] as const),
  ...FORMAT_ORIGINE.map(([slug, l, h]) => [slug, l, h, l, h] as const),
];

const pixels = (image: ReturnType<typeof sharp>) =>
  image.removeAlpha().toColourspace("srgb").raw().toBuffer();

describe("images de galerie réparées : fichier principal entier", () => {
  for (const [slug, largeur, hauteur, width, height] of CAS) {
    it.each(["webp", "avif"])(`${slug}.%s montre tout ce que montre la vignette`, async (ext) => {
      const principal = path.join(DOSSIER, `${slug}.${ext}`);
      const vignette = path.join(DOSSIER, `${slug}-thumb.webp`);
      const meta = await sharp(principal).metadata();
      expect([meta.width, meta.height]).toEqual([largeur, hauteur]);

      const petite = await sharp(vignette).metadata();
      const visuel = sharp(principal)
        .extract({
          left: Math.floor((largeur - width) / 2),
          top: Math.floor((hauteur - height) / 2),
          width,
          height,
        })
        .resize(petite.width!, petite.height!, { fit: "fill" });
      const [a, b] = await Promise.all([pixels(visuel), pixels(sharp(vignette))]);
      expect(a.length).toBe(b.length);
      let somme = 0;
      for (let i = 0; i < a.length; i++) somme += Math.abs(a[i]! - b[i]!);
      // Même visuel : 1 à 5 (compression). Visuel rogné : nettement au-dessus.
      expect(somme / a.length).toBeLessThan(6);
    });
  }

  it.each(FORMAT_ORIGINE)("%s : le semis déclare les dimensions du fichier", (slug, l, h) => {
    const semis = readFileSync(
      path.join(process.cwd(), "prisma/seeds/image-bank/seed-images.ts"),
      "utf8",
    );
    const entree = semis.split(`slug: "${slug}"`)[1]!.split("slug:")[0]!;
    expect(entree).toContain(`width: ${l},`);
    expect(entree).toContain(`height: ${h},`);
    expect(entree).toContain('orientation: "landscape"');
    expect(entree).toContain('aspectRatio: "4:3"');
  });
});
