/**
 * Photos du fondateur à montrer sur des pages indexables stables (22/12/2026) : les 14 fiches de la
 * galerie, chacune avec sa vignette servie depuis `public/images`. Consommé par la fiche fondateur,
 * les pages presse et le plan `images-equipe.xml` (qui annonce exactement les vignettes affichées).
 */
import { TEXTES_PHOTOS_FONDATEUR } from "@/content/galerie/textes-photos-fondateur";

export const PAGE_PHOTOS_FONDATEUR = "/fr/equipe/williams";

export interface LienFicheFondateur {
  href: string;
  vignette: string;
  alt: string;
  libelle: string;
  /** Dimensions réelles de la vignette (hauteur 400) : évite tout décalage de mise en page. */
  largeur: number;
  hauteur: number;
}

/** Vignettes plus larges que le 267 × 400 habituel (mesuré sur les fichiers). */
const LARGEUR_VIGNETTE: Readonly<Record<string, number>> = {
  "axion-ia-williams-jullin-discussion-atelier-bureau": 320,
};

/** Vignettes des portraits, copiées de la banque dans `public/images` (servies aussi en CI). */
const DIMENSIONS_PORTRAITS: Readonly<Record<string, { largeur: number; hauteur: number }>> = {
  "williams-jullin-portrait-sur-une-terrasse": { largeur: 300, hauteur: 400 },
  "williams-jullin-portrait-en-chemise-noire": { largeur: 300, hauteur: 285 },
  "williams-jullin-portrait-a-son-bureau": { largeur: 300, hauteur: 400 },
  "williams-jullin-portrait-pres-d-un-muret-de-pierre": { largeur: 300, hauteur: 300 },
  "williams-jullin-portrait-au-bord-de-la-mer": { largeur: 300, hauteur: 300 },
  "williams-jullin-entretien-en-etablissement-de-sante": { largeur: 300, hauteur: 390 },
  "williams-jullin-reunion-de-travail-en-salle-de-reunion": { largeur: 300, hauteur: 400 },
};

/** Fiches galerie des photos du fondateur dont les textes sont écrits dans le code. */
export const LIENS_FICHES_FONDATEUR: ReadonlyArray<LienFicheFondateur> = Object.entries(
  TEXTES_PHOTOS_FONDATEUR,
).map(([slug, t]) => {
  const portrait = DIMENSIONS_PORTRAITS[slug];
  return {
    href: `/fr/galerie/${slug}`,
    vignette: `/images/${slug}-thumb.webp`,
    alt: t.alt,
    libelle: t.title,
    largeur: portrait?.largeur ?? LARGEUR_VIGNETTE[slug] ?? 267,
    hauteur: portrait?.hauteur ?? 400,
  };
});

/** Portraits que les pages presse proposent déjà en téléchargement (`presse-photos-fondateur.ts`). */
const FICHES_DEJA_SUR_LA_PRESSE: ReadonlySet<string> = new Set([
  "/fr/galerie/williams-jullin-portrait-pres-d-un-muret-de-pierre",
  "/fr/galerie/williams-jullin-portrait-en-chemise-noire",
  "/fr/galerie/williams-jullin-portrait-a-son-bureau",
  "/fr/galerie/williams-jullin-portrait-au-bord-de-la-mer",
]);

/** Fiches montrées sur /fr/presse et le kit média : sans doublon avec leurs portraits. */
export const LIENS_FICHES_PRESSE: ReadonlyArray<LienFicheFondateur> = LIENS_FICHES_FONDATEUR.filter(
  (l) => !FICHES_DEJA_SUR_LA_PRESSE.has(l.href),
);
