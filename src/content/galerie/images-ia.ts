/**
 * Images de la galerie dont l'origine « faite avec une intelligence artificielle » est PROUVÉE : liste FERMÉE,
 * reprise de l'inventaire `docs/image-bank/L27-INVENTAIRE.md` et revérifiée dans l'historique git.
 *
 * Preuve : étiquette C2PA d'OpenAI (action `c2pa.created`, `trainedAlgorithmicMedia`) lue dans les PNG d'avant
 * #3783 (commit `5ef98de9b^`). La signature de l'étiquette n'a pas été vérifiée.
 *  - `c2pa` : étiquette sur le PNG de même nom ;
 *  - `meme-visuel-c2pa` : même visuel qu'un PNG étiqueté (comparé pixel à pixel).
 *
 * Jamais dérivée de `isAiGenerated` ni de `sourceType` (faux en base). Aucune image n'entre ici sans preuve.
 */
import { RENOMMAGES_SLUG, SLUG_HISTORIQUE } from "@/lib/galerie/redirections-g9-3";
import { estPhotoDuFondateur } from "./photos-fondateur";

export const MENTION_IMAGE_IA = {
  fr: "Image créée avec une intelligence artificielle",
  en: "Image created with artificial intelligence",
} as const;

export const SOURCE_NUMERIQUE_IA =
  "https://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia";

export interface ImageIa {
  slug: string;
  preuve: "c2pa" | "meme-visuel-c2pa";
  /** Fichier d'avant #3783 (dans `public/`) qui portait l'étiquette. */
  detail: string;
}

const A = "axion-ia-";
const F = "illustrations/formations/";
const c2pa = (nom: string): ImageIa => ({
  slug: `${A}${nom}`,
  preuve: "c2pa",
  detail: `images/${A}${nom}.png`,
});
const memeVisuel = (nom: string, detail: string): ImageIa => ({
  slug: `${A}${nom}`,
  preuve: "meme-visuel-c2pa",
  detail,
});

const BILAN = `${F}bilan-formation-ia-equipe-autonome.png`;
const EQUIPE = `${F}equipe-pme-formation-ia-atelier-pratique.png`;
const SALLE = `${F}salle-formation-ia-entreprise-sur-site.png`;
const HERO = "illustrations/home-hero-equipe.png";
const TRIANGLE = `images/${A}ville-hero-triangle-3-piliers-temps-couts-resultats-carre.png`;

export const IMAGES_FAITES_PAR_IA: ReadonlyArray<ImageIa> = [
  c2pa("architecture-groupe-international-consolidation-financiere-rh-banniere"),
  c2pa("pipeline-lead-ia-zero-intervention-humaine-7-etapes-banniere"),
  c2pa("planning-chantier-gantt-ia-conflits-detectes-temps-reel-banniere"),
  c2pa("recrutement-ia-8-semaines-a-3-semaines-80-pourcent-automatise-banniere"),
  c2pa("implantations-bandeau-contact-architectes"),
  c2pa("implantations-france-hero-architectes"),
  c2pa("ville-hero-triangle-3-piliers-temps-couts-resultats-carre"),
  memeVisuel("photo-celebration-formation-ia-reussie-equipe-satisfaite", BILAN),
  memeVisuel("bilan-formation-ia-equipe-autonome", BILAN),
  memeVisuel("photo-formateur-ia-presentation-tableau-equipe-entreprise", EQUIPE),
  memeVisuel("equipe-pme-formation-ia-atelier-pratique", EQUIPE),
  memeVisuel("photo-formation-ia-equipe-mixte-exercices-pratiques-resultat", SALLE),
  memeVisuel("salle-formation-ia-entreprise-sur-site", SALLE),
  memeVisuel(
    "photo-atelier-ia-groupe-collaborateurs-ordinateurs-ecrans",
    `${F}formateur-ia-claude-atelier-pme.png`,
  ),
  memeVisuel("equipe-ia-service-humain-12-personnes-photo-groupe", HERO),
  memeVisuel("home-hero-equipe", HERO),
  memeVisuel("next-step-demarrer-projet-ia-entreprise-etapes-simples", HERO),
  memeVisuel("automatisation-ia-triangle-temps-couts-resultats-100-gagnant-carre", TRIANGLE),
  memeVisuel("connexion-outils-crm-erp-ia-automatisation-donnees", TRIANGLE),
  memeVisuel("home-bandeau-team", "illustrations/home-bandeau-team.png"),
];

const SLUGS: ReadonlySet<string> = new Set(IMAGES_FAITES_PAR_IA.map((i) => i.slug));

/** Vrai si l'image (ancien ou nouveau slug) est dans la liste. Jamais pour une photo du fondateur. */
export function imageEstFaiteParIa(slug?: string | null): boolean {
  if (!slug || estPhotoDuFondateur({ slug })) return false;
  return [slug, RENOMMAGES_SLUG[slug], SLUG_HISTORIQUE[slug]].some((s) => !!s && SLUGS.has(s));
}

/** Slugs de la liste, pour une requête en base. */
export const SLUGS_IMAGES_IA: ReadonlyArray<string> = [...SLUGS];

/**
 * Illustrations des pages (hors galerie) dont le PNG d'origine portait l'étiquette C2PA (`detail` de la liste) :
 * mêmes règles que ci-dessus. Chemins sans extension, « / » en tête.
 */
const ILLUSTRATIONS_IA: ReadonlySet<string> = new Set(
  IMAGES_FAITES_PAR_IA.filter((i) => i.detail.startsWith("illustrations/")).map(
    (i) => `/${i.detail.replace(/\.png$/, "")}`,
  ),
);

/** Vrai pour le fichier (`/illustrations/…/<nom>.<ext>`) d'une de ces illustrations. */
export function estFichierFaitParIa(src: string): boolean {
  const chemin = /^(\/illustrations\/[^?#]+)\.(?:avif|webp|png)(?:[?#].*)?$/.exec(src)?.[1];
  return !!chemin && ILLUSTRATIONS_IA.has(chemin);
}
