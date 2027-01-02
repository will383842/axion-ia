/**
 * Une image par page d'offre (lot banque-2027-01) : le format carré, portrait ou 3:2, posé près du texte qui
 * en parle. Même fichier que la galerie. Jamais l'image principale de la page, jamais `og:image`. Origine non
 * prouvée : crédit seul, ni licence ni titulaire. Lue par `ImageDeLaPage` et par le plan des images.
 */
import { REFONTE } from "@/lib/refonte/pages";

export interface ImageDePage {
  /** Chemin de la page, sans préfixe de langue. */
  readonly chemin: string;
  /** Clé de la refonte : éteinte, la page ne montre pas l'image, le plan ne la déclare pas. */
  readonly cle: keyof typeof REFONTE.pages;
  readonly slug: string;
  readonly alt: string;
  readonly legende: string;
  readonly largeur: number;
  readonly hauteur: number;
}

const A = "axion-ia-";

export const IMAGES_DE_PAGE: ReadonlyArray<ImageDePage> = [
  {
    chemin: "/catalogue",
    cle: "catalogue",
    slug: `${A}trois-fiches-offres-point-de-depart`,
    alt: "Trois fiches d'offre en éventail, ornées d'un soleil, d'une loupe et d'une toque de diplômé",
    legende:
      "La Journée IA, l'audit ou la formation : commencez par ce qui vous sert dans votre entreprise.",
    largeur: 1080,
    hauteur: 1350,
  },
  {
    chemin: "/blog",
    cle: "blog",
    slug: `${A}question-article-liste-idees-ia-au-travail`,
    alt: "Une bulle à point d'interrogation, une page d'article et un carnet aux cases cochées",
    legende:
      "Le blog d'Axion-IA.com : une question, un article, puis un essai dans votre entreprise.",
    largeur: 1536,
    hauteur: 1024,
  },
  {
    chemin: "/cas-concrets",
    cle: "cas-concrets",
    slug: `${A}exemples-types-devis-comptes-rendus-relances`,
    alt: "Trois disques : un document, une bulle de dialogue et une enveloppe",
    legende:
      "Exemples types : des devis, des comptes rendus et des relances préparés, puis relus par vous.",
    largeur: 1080,
    hauteur: 1080,
  },
  {
    chemin: "/secteurs",
    cle: "secteurs",
    slug: `${A}grue-cloche-mairie-camion-votre-metier`,
    alt: "Une grue, une cloche de service, un bâtiment à colonnes et un camion sur quatre tuiles",
    legende: "Chantier, restauration, mairie ou livraison : Axion-IA.com part de votre métier.",
    largeur: 1080,
    hauteur: 1080,
  },
  {
    chemin: "/implementation",
    cle: "mise-en-place",
    slug: `${A}prise-coche-bulle-branche-teste-explique`,
    alt: "Trois colonnes montantes portant une prise électrique, une coche et une bulle de conversation",
    legende: "Branché, testé, puis expliqué à ceux qui s'en servent dans votre entreprise.",
    largeur: 1080,
    hauteur: 1350,
  },
  {
    chemin: "/un-a-un",
    cle: "coaching",
    slug: `${A}table-vue-de-dessus-vos-propres-dossiers`,
    alt: "Vue de dessus d'une table avec un carnet coché, un crayon, des tasses et des fauteuils face à face",
    legende: "Le Coaching IA d'Axion-IA.com avance sur les dossiers de votre entreprise.",
    largeur: 1080,
    hauteur: 1080,
  },
];

export const srcImageDePage = (i: ImageDePage): string => `/images/${i.slug}.webp`;

/** L'image montrée par cette page, ou `undefined` si la page n'en a pas ou si sa clé est éteinte. */
export function imageDeLaPage(chemin: string): ImageDePage | undefined {
  return IMAGES_DE_PAGE.find((i) => i.chemin === chemin && REFONTE.pages[i.cle] === "nouvelle");
}
