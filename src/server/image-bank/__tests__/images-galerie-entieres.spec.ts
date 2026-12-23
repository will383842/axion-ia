/**
 * Images de galerie réparées (défaut M2 de la répétition générale, #4482) : la conversion en 16:9
 * coupait le texte au bord. Le fichier principal doit montrer TOUT ce que montre la vignette,
 * centré sur un canevas 1920 × 1080 (dimensions déclarées), avec des marges unies.
 *
 * Deux vignettes possibles : le visuel seul, sans les marges, ou le cadre 16:9 entier, marges
 * comprises (`vignettes-proportions.spec.ts`). Le fichier principal est comparé à la même zone.
 *
 * Ce test vit dans deux branches : la réparation (#4555) et les vignettes refaites. Tant que les
 * fichiers rognés sont TOUS là, la réparation n'est pas arrivée et le contenu n'est pas comparé.
 * Dès qu'un seul a changé, les 34 le sont : un seul fichier rogné remis fait rougir.
 *
 * Quatre visuels n'ont pas un bord uni : des marges s'y verraient. Une fois la réparation arrivée,
 * leur fichier principal est le visuel entier à son format d'origine (4:3), sans marge, et leur
 * vignette est en 4:3 elle aussi.
 */
import { createHash } from "node:crypto";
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
  ["axion-ia-analyse-contrat-clauses-risque-68-pages-2-minutes-ia-banniere", 1440, 1080],
  ["axion-ia-crm-scoring-contacts-action-automatique-bon-moment-banniere", 1080, 1080],
  ["axion-ia-dispatch-interventions-carte-technicien-bon-endroit-ia-banniere", 1080, 1080],
  ["axion-ia-gestion-factures-comptabilite-capture-extraction-validation-ia-banniere", 1440, 1080],
  ["axion-ia-personnalisation-temps-reel-2847-visiteurs-experience-unique-ia-banniere", 1536, 1024],
  ["axion-ia-prevision-tresorerie-90-jours-zero-saisie-zero-surprise-banniere", 1440, 1080],
  ["axion-ia-rapport-performance-hebdomadaire-automatique-lundi-matin-banniere", 1440, 1080],
  ["axion-ia-tampon-validation-encre-terracotta-automatisation-documents-banniere", 1440, 1080],
  ["axion-ia-veille-concurrentielle-847-sources-12-signaux-ia-banniere", 1080, 1080],
];

/** slug → dimensions du fichier principal sans marge, une fois la réparation arrivée. */
const FORMAT_ORIGINE: ReadonlyMap<string, readonly [number, number]> = new Map([
  ["axion-ia-rapport-performance-hebdomadaire-automatique-lundi-matin-banniere", [1448, 1086]],
  ["axion-ia-analyse-contrat-clauses-risque-68-pages-2-minutes-ia-banniere", [1448, 1086]],
  ["axion-ia-tampon-validation-encre-terracotta-automatisation-documents-banniere", [1448, 1086]],
  [
    "axion-ia-gestion-factures-comptabilite-capture-extraction-validation-ia-banniere",
    [1448, 1086],
  ],
]);

/** Empreinte des 34 fichiers rognés, avant la réparation. */
const EMPREINTE_ROGNES = "d6c18b70fadcf98303cc53c90830c5443304700db589c3a826bf474aefb7945d";
const empreinte = createHash("sha256");
for (const [slug] of REPAREES) {
  for (const ext of ["webp", "avif"]) {
    empreinte.update(readFileSync(path.join(DOSSIER, `${slug}.${ext}`)));
  }
}
const REPARATION_ARRIVEE = empreinte.digest("hex") !== EMPREINTE_ROGNES;

const pixels = (image: ReturnType<typeof sharp>) =>
  image.removeAlpha().toColourspace("srgb").raw().toBuffer();

describe("images de galerie réparées : fichier principal entier", () => {
  for (const [slug, largeurVisuel, hauteurVisuel] of REPAREES) {
    it.each(["webp", "avif"])(`${slug}.%s montre tout ce que montre la vignette`, async (ext) => {
      const principal = path.join(DOSSIER, `${slug}.${ext}`);
      const vignette = path.join(DOSSIER, `${slug}-thumb.webp`);
      const origine = REPARATION_ARRIVEE ? FORMAT_ORIGINE.get(slug) : undefined;
      const [largeur, hauteur] = origine ?? [LARGEUR, HAUTEUR];
      const meta = await sharp(principal).metadata();
      expect([meta.width, meta.height]).toEqual([largeur, hauteur]);
      if (!REPARATION_ARRIVEE) return;

      const petite = await sharp(vignette).metadata();
      const cadreEntier = petite.width! * HAUTEUR === petite.height! * LARGEUR;
      const [width, height] =
        origine ?? (cadreEntier ? [LARGEUR, HAUTEUR] : [largeurVisuel, hauteurVisuel]);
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

  it.each([...FORMAT_ORIGINE])("%s : le semis déclare les dimensions du fichier", (slug, dims) => {
    const semis = readFileSync(
      path.join(process.cwd(), "prisma/seeds/image-bank/seed-images.ts"),
      "utf8",
    );
    const entree = semis.split(`slug: "${slug}"`)[1]!.split("slug:")[0]!;
    const [l, h] = REPARATION_ARRIVEE ? dims : [LARGEUR, HAUTEUR];
    expect(entree).toContain(`width: ${l},`);
    expect(entree).toContain(`height: ${h},`);
    expect(entree).toContain(`aspectRatio: "${REPARATION_ARRIVEE ? "4:3" : "16:9"}"`);
  });
});
