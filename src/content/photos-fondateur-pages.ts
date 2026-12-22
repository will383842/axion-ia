/**
 * Photos du fondateur à montrer sur des pages indexables stables (22/12/2026) : les six portraits de la
 * banque figée (10 à 15) et le portrait « home-founder-william », jusqu'ici absents de toute page
 * annoncée à Google Images. Consommé par la fiche fondateur et par le plan `images-equipe.xml`.
 * La rotation existante (`photo-fondateur-banque.ts`) n'est pas touchée : ces affichages sont fixes.
 */
import { PHOTOS_FONDATEUR } from "@/lib/equipe/photo-fondateur-banque";
import { TEXTES_PHOTOS_FONDATEUR } from "@/content/galerie/textes-photos-fondateur";

export const PAGE_PHOTOS_FONDATEUR = "/fr/equipe/williams";

export interface PortraitStable {
  src: string;
  largeur: number;
  hauteur: number;
  alt: string;
}

export const PORTRAIT_HOME_FONDATEUR: PortraitStable = {
  src: "/illustrations/home-founder-william.avif",
  largeur: 2048,
  hauteur: 2048,
  alt: "Williams Jullin, fondateur d'Axion-IA.com, en veste beige sur chemise blanche, devant un feuillage vert",
};

/** Portraits 10 à 15 (carrés 400, AVIF) puis le portrait « home ». */
export const PORTRAITS_STABLES: ReadonlyArray<PortraitStable> = [
  ...PHOTOS_FONDATEUR.map((p) => ({ src: p.src400, largeur: 400, hauteur: 400, alt: p.alt })),
  PORTRAIT_HOME_FONDATEUR,
];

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
