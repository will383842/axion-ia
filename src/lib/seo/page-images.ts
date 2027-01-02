// ============================================================================
// SSOT — Manifeste d'images par page (SEO / Google Images / AEO)
// ============================================================================
//
// Source unique de vérité pour les images « éditoriales/marketing » réellement
// affichées sur chaque page de service. Consommée par TROIS consommateurs, ce
// qui garantit qu'ils ne divergent JAMAIS (avant ce module, le JSON-LD des pages
// et le sitemap images étaient déclarés à deux endroits distincts qui avaient
// dérivé : le sitemap pointait encore l'ancienne architecture `-ia` + d'anciennes
// images, laissant les vraies photos hors de toute couverture Google Images) :
//
//   1. Le rendu `<Image>` de la page (src + alt + dimensions).
//   2. Le JSON-LD `ImageObject` @graph (via `buildPageImageGraphJsonLd`, seo.ts).
//   3. Le sitemap images (`app/sitemap-images-services.xml/route.ts`).
//
// RÈGLE : une image ajoutée/retirée ici se propage automatiquement et à
// l'identique dans le DOM, le JSON-LD et le sitemap — avec la MÊME URL crawlable.
//
// ⚠️ Contrainte URL : `src` doit être le chemin d'un fichier statique RÉELLEMENT
// servi et crawlable (sous `/public`, donc `Allow: /` dans robots.txt). C'est
// cette URL brute qui devient le `contentUrl` du JSON-LD ET le `<image:loc>` du
// sitemap — cohérence de bout en bout (le rendu passe, lui, par l'optimiseur
// `/_next/image`, ce qui est sans incidence : le sitemap est la voie de
// découverte autoritaire pour Google Images).
//
// ⚠️ Les `alt`/`name` DOIVENT rester identiques au texte déjà rendu par la page
// (aucune régression a11y/SEO). En cas de doute, la page est la référence.

import {
  AFFICHES,
  AFFICHES_IA_OUVERTE,
  CHEMIN_AFFICHES,
  DOSSIER_AFFICHES,
  VUE_ENSEMBLE,
  srcAffiche,
} from "@/content/affiches";
import { APERCU_DIMENSIONS, COUVERTURE_GUIDE, textesPageGuide } from "@/content/guide-ia-page";
import { CLIENT_SECTORS } from "@/content/sectors";
import { PHOTOS_PRESSE_FONDATEUR } from "@/content/presse-photos-fondateur";
import { catalogueOuvert } from "@/lib/refonte/catalogue-ouvert";
import { REFONTE, type ChoixRefonte } from "@/lib/refonte/pages";
import {
  DESSINS_CATALOGUE,
  LARGEUR_JPEG_DESSIN,
  hauteurJpegDessin,
  srcJpegDessin,
} from "@/content/catalogue-dessins";
import { IMAGES_DE_PAGE, imageDeLaPage, srcImageDePage } from "@/content/images-de-page-2027";
import { estImageUnsplash } from "@/lib/images/photos-unsplash-locales";

/** Emplacement de rendu de l'image sur la page (pour que la page filtre son manifeste). */
export type PageImageSlot =
  | "grid" // grille de photos illustratives
  | "banner" // bandeau full-bleed / quadriptyque
  | "portrait" // portrait fondateur / formateur
  | "hero" // visuel principal du héros
  | "affiche" // affiche ou flyer de la marque
  | "dessin" // dessin du catalogue (JPEG de son SVG)
  | "inline"; // illustration inline dans le corps

export interface PageImage {
  /** Chemin racine du fichier statique servi (crawlable). Ex. "/illustrations/formations/x.png". */
  src: string;
  nameFr: string;
  nameEn: string;
  altFr: string;
  altEn: string;
  width: number;
  height: number;
  /**
   * `true` = image représentative de la page (héro). Une seule par page idéalement.
   * Émet `representativeOfPage: true` sur l'ImageObject + sert de
   * `primaryImageOfPage` sur le nœud WebPage/CollectionPage.
   */
  representativeOfPage?: boolean;
  /** Emplacement de rendu (permet à la page de filtrer). Optionnel (SEO-only si absent). */
  slot?: PageImageSlot;
  /** Format d'encodage MIME. Défaut déduit de l'extension du fichier. */
  encodingFormat?: string;
  /**
   * Origine du fichier — GEO-037 (audit GEO/AEO 2026-08-14).
   *
   * `own` (défaut) : production Axion-IA.com. Le fichier ET les droits sont à nous,
   * la licence CC BY 4.0 déclarée aux sitemaps images est donc exacte. Exception : les portraits
   * du fondateur (`estFichierPhotoDuFondateur`), tous droits réservés, n'en déclarent aucune.
   *
   * `unsplash` : photo tierce curée puis servie depuis notre domaine. Le
   * FICHIER est chez nous, le DROIT reste au photographe (CGU Unsplash §9,
   * attribution rendue sur la page). On ne peut donc PAS la licencier CC BY :
   * les consommateurs déclarent la licence Unsplash et le crédit du photographe.
   *
   * ⚠️ Déclarer une licence qu'on n'a pas le droit d'accorder est un défaut
   * juridique autant qu'un défaut SEO — Google Images affiche le badge
   * « Licensable » sur la foi de cette déclaration.
   */
  origin?: "own" | "unsplash";
}

export interface PageImagesManifest {
  /** Path SANS préfixe de locale. Ex. "/formations". */
  path: string;
  images: readonly PageImage[];
}

// ---------------------------------------------------------------------------
// Manifeste
// ---------------------------------------------------------------------------
// Une entrée par route qui AFFICHE réellement les fichiers déclarés (IMAGES-145, enquête 140 § 3).
// Les pages qui ne montrent que des dessins SVG n'ont aucune entrée.
// Témoin : `tests/unit/seo/images-declarees-dans-la-page.spec.tsx`.

/** Photos des 10 secteurs, rendues par `/secteurs` : [slug, alt FR des pages secteur, alt EN]. */
const PHOTOS_SECTEURS: ReadonlyArray<readonly [string, string, string]> = [
  [
    "comptabilite_finance",
    "Mains sur un carnet à spirale près d’un ordinateur portable, lunettes posées sur un bureau clair",
    "Hands on a spiral notebook next to a laptop, glasses on a light desk.",
  ],
  [
    "btp_immobilier",
    "Vue aérienne d’un chantier avec une équipe en gilets de couleur sur une dalle",
    "Aerial view of a construction site with a crew in coloured vests on a concrete slab.",
  ],
  [
    "restauration_hotellerie",
    "Un cuisinier prépare des plats dans une cuisine professionnelle",
    "A cook preparing dishes in a professional kitchen.",
  ],
  [
    "sante_medecine",
    "Équipe soignante en tenue de bloc réunie autour d’un plan de travail",
    "Care team in surgical scrubs gathered around a work surface.",
  ],
  [
    "juridique",
    "Vieux livres reliés dans une bibliothèque en bois éclairée",
    "Old bound books in a lit wooden bookcase.",
  ],
  [
    "commerce_retail",
    "Une vendeuse et une cliente autour d’un terminal de paiement en boutique",
    "A shop assistant and a customer at a payment terminal in a store.",
  ],
  [
    "industrie_logistique",
    "Une personne marche dans une allée d’entrepôt entre de hauts rayonnages",
    "A person walking down a warehouse aisle between tall racks.",
  ],
  [
    "artisanat_services",
    "Mains d’artisan dessinant sur un établi parmi des pièces colorées",
    "A craftsperson’s hands drawing on a workbench among coloured pieces.",
  ],
  [
    "rh_recrutement",
    "Trois femmes en réunion autour d’une table dans une salle lumineuse",
    "Three women meeting around a table in a bright room.",
  ],
  [
    "collectivites_public",
    "Grande salle de lecture voûtée d’une bibliothèque publique aux longues tables",
    "Large vaulted reading room of a public library with long tables.",
  ],
];

const SECTEURS_PAGE_IMAGES: readonly PageImage[] = PHOTOS_SECTEURS.map(
  ([slug, altFr, altEn], i) => {
    const secteur = CLIENT_SECTORS.find((s) => s.slug === slug)!;
    return {
      src: `/refonte/secteurs/${slug}-1200.webp`,
      // Photo Unsplash : fichier chez nous, droits au photographe (GEO-037).
      origin: "unsplash",
      nameFr: `${secteur.labelFr} et intelligence artificielle — Axion-IA.com`,
      nameEn: `${secteur.labelFr} and artificial intelligence — Axion-IA.com`,
      altFr,
      altEn,
      width: 1200,
      height: 750,
      slot: "grid",
      ...(i === 0 ? { representativeOfPage: true } : {}),
    };
  },
);

/** Les portraits à télécharger du kit média : mêmes fichiers et mêmes textes que la page. */
const PRESSE_PAGE_IMAGES: readonly PageImage[] = PHOTOS_PRESSE_FONDATEUR.map((ph, i) => ({
  src: ph.src,
  nameFr: ph.legende,
  nameEn: `Williams Jullin, founder of Axion-IA.com, portrait ${i + 1}`,
  altFr: ph.alt,
  altEn: [
    "Williams Jullin, founder of Axion-IA.com, in a light blue shirt, leaning on a stone wall",
    "Williams Jullin, founder of Axion-IA.com, in a dark shirt, hills in the background",
    "Williams Jullin, founder of Axion-IA.com, in a white shirt, sitting at his desk",
    "Williams Jullin, founder of Axion-IA.com, in a light blue shirt, by the sea",
  ][i]!,
  width: ph.largeur,
  height: ph.hauteur,
  slot: "portrait",
  ...(i === 0 ? { representativeOfPage: true } : {}),
}));

/** La page qui les montre : le kit média ; l'ancienne page presse si la refonte est éteinte (même règle que `images-equipe.xml`). */
const CHEMIN_PORTRAITS_PRESSE =
  (REFONTE.pages.presse as ChoixRefonte) === "nouvelle" ? "/presse/kit-media" : "/presse";

/** Affiches et flyers : déclarés SEULEMENT quand la page est allumée (`AFFICHES_IA_OUVERTE`). */
const AFFICHES_PAGE_IMAGES: readonly PageImage[] = [
  {
    src: `${DOSSIER_AFFICHES}/${VUE_ENSEMBLE.fichier}.jpg`,
    nameFr: VUE_ENSEMBLE.titre,
    nameEn: VUE_ENSEMBLE.titre,
    altFr: VUE_ENSEMBLE.alt,
    altEn: VUE_ENSEMBLE.alt,
    width: VUE_ENSEMBLE.largeur,
    height: VUE_ENSEMBLE.hauteur,
    representativeOfPage: true,
    slot: "affiche",
  },
  ...AFFICHES.map((a): PageImage => ({
    src: srcAffiche(a),
    nameFr: a.titre,
    nameEn: a.titre,
    altFr: a.alt,
    altEn: a.alt,
    width: a.largeur,
    height: a.hauteur,
    slot: "affiche",
  })),
];

/** Dessins du catalogue : déclarés SEULEMENT quand la page est ouverte. Le décor n'en est pas. */
const DESSINS_PAGE_IMAGES: readonly PageImage[] = Object.values(DESSINS_CATALOGUE).map(
  (d, i): PageImage => ({
    src: srcJpegDessin(d),
    nameFr: d.titre,
    nameEn: d.titre,
    altFr: d.alt,
    altEn: d.alt,
    width: LARGEUR_JPEG_DESSIN,
    height: hauteurJpegDessin(d),
    ...(i === 0 ? { representativeOfPage: true } : {}),
    slot: "dessin",
  }),
);

const PAGES_DECLAREES: readonly PageImagesManifest[] = [
  ...(catalogueOuvert() ? [{ path: "/catalogue", images: DESSINS_PAGE_IMAGES }] : []),
  ...(AFFICHES_IA_OUVERTE ? [{ path: CHEMIN_AFFICHES, images: AFFICHES_PAGE_IMAGES }] : []),
  {
    path: "/a-propos",
    images: [
      {
        src: "/refonte/pages/a-propos/williams-jullin-visage-600.webp",
        nameFr: "Williams Jullin — fondateur d'Axion-IA.com",
        nameEn: "Williams Jullin — Axion-IA.com founder",
        altFr: "Portrait de Williams Jullin, fondateur d’Axion-IA.com",
        altEn: "Portrait of Williams Jullin, founder of Axion-IA.com.",
        width: 600,
        height: 760,
        representativeOfPage: true,
        slot: "portrait",
      },
    ],
  },
  {
    path: "/equipe/williams",
    images: [
      {
        src: "/illustrations/axion-ia-williams-jullin-fondateur-portrait.avif",
        nameFr: "Williams Jullin — fondateur d'Axion-IA.com",
        nameEn: "Williams Jullin — Axion-IA.com founder",
        altFr: "Portrait de Williams Jullin, fondateur et dirigeant d'Axion-IA.com",
        altEn: "Portrait of Williams Jullin, founder and CEO of Axion-IA.com.",
        width: 2048,
        height: 2048,
        representativeOfPage: true,
        slot: "portrait",
      },
    ],
  },
  // Aucune image déclarée : la page n'affiche que des dessins SVG (IMAGES-119).
  { path: "/cas-concrets", images: [] },
  { path: "/secteurs", images: SECTEURS_PAGE_IMAGES },
  // ===== Certification Qualiopi (réassurance qualité) =====
  // Les 4 illustrations « certifié Qualiopi » (hero, bandeau, 2 inline) sont retirées de
  // public/ jusqu'au certificat : voir private/qualiopi-attente-certificat/LISIMOI.md.
  {
    path: "/certification-qualiopi",
    images: [
      {
        src: "/illustrations/formations/salle-formation-ia-entreprise-sur-site.avif",
        nameFr: "Salle de formation IA en entreprise — qualité certifiée Qualiopi",
        nameEn: "Corporate AI training room — Qualiopi-certified quality",
        altFr:
          "Dans une salle lumineuse, une intervenante présente un schéma sur un écran mural à une équipe équipée d'ordinateurs portables",
        altEn:
          "In a bright room, a woman presents a diagram on a wall screen to a team working on laptops.",
        width: 1536,
        height: 1024,
        slot: "grid",
      },
      {
        src: "/illustrations/formations/formateur-ia-claude-atelier-pme.avif",
        nameFr: "Présentation de Claude devant une salle nombreuse",
        nameEn: "Claude presented to a large audience",
        altFr:
          "Un intervenant debout près d'un écran présente l'outil Claude à un public nombreux, assis de dos dans une salle",
        altEn:
          "A speaker standing next to a screen presents the Claude tool to a large seated audience seen from behind",
        width: 1536,
        height: 1024,
        slot: "grid",
      },
      {
        src: "/images/axion-ia-atelier-pratique-ia-equipe-exercices-mains-dans-la-masse.avif",
        nameFr: "Formation IA : apprendre, expérimenter, innover",
        nameEn: "AI training: learn, experiment, innovate",
        altFr:
          "Affiche Axion-IA.com « Formation IA : apprendre, expérimenter, innover », avec un carnet, un stylo et un café",
        altEn:
          "Axion-IA.com “Formation IA” poster with the words Apprendre, Expérimenter, Innover, next to a notebook, a pen and a cup of coffee",
        width: 1536,
        height: 1024,
        slot: "grid",
      },
      {
        src: "/images/axion-ia-formation-intelligence-artificielle-equipes.avif",
        nameFr: "Vos équipes formées à l'IA",
        nameEn: "Your teams trained in AI",
        altFr:
          "Visuel Axion-IA.com « Vos équipes, formées à l'IA » avec des silhouettes de collaborateurs sur fond orange",
        altEn:
          "Axion-IA.com visual “Vos équipes, formées à l'IA” with silhouettes of team members on an orange background",
        width: 1536,
        height: 1024,
        slot: "grid",
      },
      {
        src: "/illustrations/axion-ia-williams-jullin-fondateur-portrait.avif",
        nameFr: "Williams — Fondateur Axion-IA.com, organisme certifié Qualiopi",
        nameEn: "Williams — Axion-IA.com founder, Qualiopi-certified provider",
        altFr:
          "Portrait de Williams Jullin, fondateur d'Axion-IA.com : cheveux gris, veste beige, feuillage vert en arrière-plan",
        altEn:
          "Portrait of Williams Jullin, founder of Axion-IA.com: grey hair, beige jacket, green foliage in the background.",
        width: 2048,
        height: 2048,
        slot: "portrait",
      },
    ],
  },
  { path: CHEMIN_PORTRAITS_PRESSE, images: PRESSE_PAGE_IMAGES },
  // Lot L1 (2026-09-25) — les deux photos Unsplash d'ambiance (bureau, livre
  // ouvert) sont retirées : la page montre désormais le GUIDE lui-même. Les
  // fichiers sont tirés du rendu du PDF, produit par Axion-IA.com : `origin` par
  // défaut (`own`). Alt et noms construits depuis `content/guide-ia-page.ts`,
  // que la page rend : ils ne peuvent pas diverger.
  {
    path: "/guide-ia",
    images: [
      {
        src: COUVERTURE_GUIDE.src,
        nameFr: "Couverture du Guide IA entreprise 2026 — Axion-IA.com",
        nameEn: "Cover of the Enterprise AI guide 2026 — Axion-IA.com",
        altFr: textesPageGuide("fr").hero.altCouverture,
        altEn: textesPageGuide("en").hero.altCouverture,
        width: COUVERTURE_GUIDE.width,
        height: COUVERTURE_GUIDE.height,
        representativeOfPage: true,
        slot: "hero",
      },
      ...textesPageGuide("fr").apercu.pages.map((fr, i) => {
        const en = textesPageGuide("en").apercu.pages[i]!;
        return {
          src: fr.src,
          nameFr: `Guide IA entreprise 2026, page ${fr.page} : ${fr.titre}`,
          nameEn: `Enterprise AI guide 2026, page ${en.page}: ${en.titre}`,
          altFr: fr.alt,
          altEn: en.alt,
          width: APERCU_DIMENSIONS.width,
          height: APERCU_DIMENSIONS.height,
          slot: "inline" as const,
        };
      }),
    ],
  },
];

/**
 * IMAGES-125 — toute photo Unsplash est marquée ici d'après les fichiers de crédit : une entrée
 * qui oublie `origin` ne peut plus sortir sous la licence d'Axion-IA.com.
 */
export const PAGE_IMAGES_MANIFEST: readonly PageImagesManifest[] = PAGES_DECLAREES.map((page) => ({
  path: page.path,
  images: page.images.map((img) =>
    estImageUnsplash(img.src) ? { ...img, origin: "unsplash" as const } : img,
  ),
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Le manifeste tel que le PLAN DES IMAGES le publie : s'y ajoutent les affiches montrées sur leur page d'offre ou de
 * situation (`AffichesDeLaPage`, même fichier, même adresse) et l'image de page (`ImageDeLaPage`). Elles restent HORS
 * de `getPageImages` : la page émet elle-même leur `ImageObject`, et aucune ne devient l'image principale de la page.
 */
export function avecAffichesSurLesPages(
  manifeste: readonly PageImagesManifest[],
): readonly PageImagesManifest[] {
  const plan = manifeste.map((e) => ({ path: e.path, images: [...e.images] }));
  for (const a of AFFICHES_IA_OUVERTE ? AFFICHES : []) {
    let entree = plan.find((e) => e.path === a.lien.chemin);
    if (!entree) plan.push((entree = { path: a.lien.chemin, images: [] }));
    entree.images.push({
      src: srcAffiche(a),
      nameFr: a.titre,
      nameEn: a.titre,
      altFr: a.alt,
      altEn: a.alt,
      width: a.largeur,
      height: a.hauteur,
      slot: "affiche",
    });
  }
  for (const { chemin } of IMAGES_DE_PAGE) {
    const image = imageDeLaPage(chemin);
    if (!image) continue;
    let entree = plan.find((e) => e.path === chemin);
    if (!entree) plan.push((entree = { path: chemin, images: [] }));
    entree.images.push({
      src: srcImageDePage(image),
      nameFr: image.alt,
      nameEn: image.alt,
      altFr: image.alt,
      altEn: image.alt,
      width: image.largeur,
      height: image.hauteur,
      slot: "inline",
    });
  }
  return plan;
}

const IMAGES_BY_PATH: ReadonlyMap<string, readonly PageImage[]> = new Map(
  PAGE_IMAGES_MANIFEST.map((entry) => [entry.path, entry.images]),
);

/** Normalise un path (strip trailing slash sauf racine) pour le lookup. */
function normalizePath(path: string): string {
  if (path === "/") return "/";
  return path.replace(/\/+$/, "");
}

/** Images du manifeste pour une route (sans préfixe de locale). `[]` si aucune. */
export function getPageImages(path: string): readonly PageImage[] {
  return IMAGES_BY_PATH.get(normalizePath(path)) ?? [];
}

/** Une image précise du manifeste par (path, src). `undefined` si absente. */
export function getPageImage(path: string, src: string): PageImage | undefined {
  return getPageImages(path).find((img) => img.src === src);
}

/** L'image représentative d'une page (ou la première, ou `undefined`). */
export function getRepresentativePageImage(path: string): PageImage | undefined {
  const images = getPageImages(path);
  return images.find((img) => img.representativeOfPage) ?? images[0];
}
