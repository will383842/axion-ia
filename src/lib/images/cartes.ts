/**
 * Catalogue des cartes d'image à contenu FIXE (services, offres, événement du Tour). Chaque carte
 * est un gabarit de la charte rempli de textes écrits ici, sans donnée personnelle : la même carte
 * sert tous les collaborateurs. Servies par `/api/og/images/<slug>` (aucune signature : le contenu
 * est dans ce fichier, personne ne peut le faire varier par l'URL).
 *
 * ⚠️ Aucun import de `@/env`, `@/lib/brand`, `@/lib/site-url` : ce module est lu par la route
 * d'image et par les `generateMetadata` ; l'origine du site est ajoutée par l'appelant.
 */
import { IMAGES_VERSION } from "./cache";
import { altImage } from "./index";
import { OG_IMAGE_HAUTEUR, OG_IMAGE_LARGEUR } from "../og-format";
import type { DonneesEntree, Role } from "./regles";

interface Carte<R extends Role = Role> {
  role: R;
  donnees: DonneesEntree<R>;
  /** Nom du fichier-contenu de l'ImageObject (descriptif, sans prix). */
  nom: string;
}

const carte = <R extends Role>(c: Carte<R>): Carte<R> => c;

export const CARTES = {
  "guide-ia": carte({
    role: "offre",
    nom: "Guide IA pour dirigeants, guide PDF d'Axion-IA.com",
    donnees: {
      titre: "Le guide de l'IA pour dirigeants",
      accent: "guide",
      sousTitre: "Par où commencer avec l'IA, sans jargon.",
      rubrique: "ressources",
      objet: "Guide IA",
      cachet: "Guide PDF",
    },
  }),
  "diagnostic-ia": carte({
    role: "offre",
    nom: "Un premier échange gratuit en visio ou au téléphone avec Axion-IA.com",
    donnees: {
      titre: "Parlons de votre projet IA",
      accent: "projet",
      sousTitre: "Un premier échange en visio ou au téléphone.",
      rubrique: "audit",
      objet: "Premier échange",
      cachet: "Échange gratuit",
    },
  }),
  "tour-france-ia": carte({
    role: "evenement",
    nom: "Tour France IA, une journée offerte dans votre ville",
    donnees: {
      titre: "Le Tour France IA arrive dans votre ville",
      accent: "ville",
      lieu: "Dans toute la France",
      sousTitre: "Une journée offerte : audit et formation de votre équipe.",
    },
  }),
  "audit-ia": carte({
    role: "service",
    nom: "Audit IA de votre entreprise par Axion-IA.com",
    donnees: {
      titre: "Audit IA de votre entreprise",
      accent: "Audit",
      sousTitre: "Nous repérons où l'IA vous fait gagner du temps.",
      rubrique: "audit",
      ton: "orange",
    },
  }),
  "formations-ia": carte({
    role: "service",
    nom: "Formations IA pour vos équipes par Axion-IA.com",
    donnees: {
      titre: "Formations IA pour vos équipes",
      accent: "équipes",
      sousTitre: "Des ateliers concrets, pas de la théorie.",
      rubrique: "formation",
      ton: "safran",
    },
  }),
  "implementation-ia": carte({
    role: "service",
    nom: "Mise en œuvre de l'IA dans votre entreprise par Axion-IA.com",
    donnees: {
      titre: "Mettez l'IA au travail dans votre entreprise",
      accent: "travail",
      sousTitre: "Nous réalisons avec vous vos premières automatisations.",
      rubrique: "automatisation",
      ton: "orange",
    },
  }),
} as const;

export type SlugCarte = keyof typeof CARTES;
export const SLUGS_CARTES = Object.keys(CARTES) as SlugCarte[];
export const CHEMIN_CARTES = "/api/og/images";

export const estSlugCarte = (v: string): v is SlugCarte =>
  Object.prototype.hasOwnProperty.call(CARTES, v);

/** URL relative de la carte (versionnée : cache immuable). */
export const urlCarte = (slug: SlugCarte): string => `${CHEMIN_CARTES}/${slug}?v=${IMAGES_VERSION}`;

/** Texte alternatif de la carte (dit ce qu'on voit, écrit « Axion-IA.com »). */
export const altCarte = (slug: SlugCarte): string => {
  const c = CARTES[slug];
  return altImage(c.role, c.donnees as never);
};

/** Champs `ogImage*` à étaler dans `buildProductMetadata` (origine ajoutée par l'appelant). */
export const partageCarte = (slug: SlugCarte, origine: string) => ({
  ogImage: `${origine}${urlCarte(slug)}`,
  ogImageWidth: OG_IMAGE_LARGEUR,
  ogImageHeight: OG_IMAGE_HAUTEUR,
  ogImageAlt: altCarte(slug),
});

/** `ImageObject` schema.org de la carte (le `contentUrl` est la carte elle-même). */
export const imageObjectCarte = (slug: SlugCarte, origine: string) => ({
  "@type": "ImageObject",
  "@id": `${origine}${CHEMIN_CARTES}/${slug}#image`,
  contentUrl: `${origine}${urlCarte(slug)}`,
  url: `${origine}${urlCarte(slug)}`,
  name: CARTES[slug].nom,
  caption: altCarte(slug),
  description: altCarte(slug),
  width: OG_IMAGE_LARGEUR,
  height: OG_IMAGE_HAUTEUR,
  encodingFormat: "image/png",
  inLanguage: "fr-FR",
});
