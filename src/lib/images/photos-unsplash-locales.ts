/**
 * Photos Unsplash copiées sur notre domaine (IMAGES-125) : le fichier est chez nous, le droit
 * reste au photographe. Elles ne sortent jamais sous la licence CC BY 4.0 d'Axion-IA.com.
 *
 * La liste n'est pas recopiée à la main : elle est lue dans les fichiers de crédit écrits par les
 * scripts de curation (`scripts/curate-*-unsplash.mjs`). Ajouter une photo à l'un de ces fichiers
 * suffit ; un NOUVEAU fichier de crédit doit être branché ici
 * (témoin : `tests/unit/seo/images-licence-unsplash.spec.ts`).
 */
import { ABOUT_PHOTO_CREDITS } from "@/content/a-propos/about-photos";
import { FAQ_PHOTO_CREDITS } from "@/content/faq/faq-photos";
import { FORMATIONS_V2 } from "@/content/formations/catalog-v2";
import { FORMATION_CARD_PHOTOS } from "@/content/formations/catalog-v2-photos";
import { HOME_PHOTO_CREDITS, homePhotoSrc } from "@/content/home/home-photos";
import { UN_A_UN_CAS_USAGE } from "@/content/interventions/un-a-un-cas-usage";
import { EDITORIAL_PHOTOS } from "@/content/pages/editorial-photos";
import { MEMO_ISERE_PHOTOS } from "@/content/recrutement/memo-isere-photos";
import { ROI_PHOTO_CREDITS } from "@/content/roi/roi-photos";
import { SECTOR_PHOTO_CREDITS } from "@/content/secteurs/sector-photos";
import { VISIBILITE_UNSPLASH } from "@/content/visibilite-entreprise-unsplash";
import { estUrlPhotoUnsplash } from "@/lib/images/photo-unsplash";

/** Chemin public → nom du photographe. */
function construire(): ReadonlyMap<string, string> {
  const photos = new Map<string, string>();
  const parEmplacement = (
    dossier: string,
    credits: Readonly<Record<string, { readonly photographer: string }>>,
  ) => {
    for (const [slot, c] of Object.entries(credits)) {
      photos.set(`/illustrations/${dossier}/${slot}.avif`, c.photographer);
    }
  };

  parEmplacement("a-propos", ABOUT_PHOTO_CREDITS);
  parEmplacement("faq", FAQ_PHOTO_CREDITS);
  parEmplacement("roi", ROI_PHOTO_CREDITS);
  parEmplacement("secteurs", SECTOR_PHOTO_CREDITS);
  // `/secteurs` sert les mêmes photos en WebP, sous un autre dossier.
  for (const [slug, c] of Object.entries(SECTOR_PHOTO_CREDITS)) {
    for (const taille of [96, 640, 1200]) {
      photos.set(`/refonte/secteurs/${slug}-${taille}.webp`, c.photographer);
    }
  }
  for (const [slot, c] of Object.entries(HOME_PHOTO_CREDITS)) {
    photos.set(homePhotoSrc(slot), c.photographer);
  }
  for (const p of [...Object.values(EDITORIAL_PHOTOS), ...Object.values(MEMO_ISERE_PHOTOS)]) {
    photos.set(p.src, p.photographer);
  }
  for (const p of VISIBILITE_UNSPLASH) photos.set(p.src, p.photographer);
  for (const p of Object.values(FORMATION_CARD_PHOTOS)) photos.set(p.src, p.credit.name);
  for (const f of FORMATIONS_V2) {
    if (f.imageSrc && f.imageCredit) photos.set(f.imageSrc, f.imageCredit.name);
    for (const c of f.casUsageFr ?? []) {
      if (c.imageSrc && c.imageCredit) photos.set(c.imageSrc, c.imageCredit.name);
    }
  }
  for (const cas of Object.values(UN_A_UN_CAS_USAGE).flat()) {
    photos.set(cas.imageSrc, cas.imageCredit.name);
  }
  return photos;
}

export const PHOTOS_UNSPLASH_LOCALES: ReadonlyMap<string, string> = construire();

/**
 * Dossier entièrement tiré d'Unsplash (enquête 140 § 1) : des fichiers que plus aucun contenu ne
 * cite ont perdu leur crédit dans le code, pas leur origine.
 */
const DOSSIER_FICHES_UNSPLASH = "/illustrations/formations/fiches/";

/** Vrai pour une copie locale connue, une photo de fiche de formation ou une URL Unsplash. */
export function estImageUnsplash(src: string): boolean {
  return (
    PHOTOS_UNSPLASH_LOCALES.has(src) ||
    src.startsWith(DOSSIER_FICHES_UNSPLASH) ||
    estUrlPhotoUnsplash(src)
  );
}

/** Nom du photographe d'après les crédits existants ; `null` s'il n'est pas connu. */
export function nomPhotographeUnsplash(src: string): string | null {
  return PHOTOS_UNSPLASH_LOCALES.get(src)?.trim() || null;
}

/** Crédit à publier : le photographe s'il est connu, sinon Unsplash seul. */
export function creditImageUnsplash(src: string, locale: "fr" | "en"): string {
  const nom = nomPhotographeUnsplash(src);
  if (!nom) return "Unsplash";
  return `${locale === "fr" ? "Photo :" : "Photo:"} ${nom} / Unsplash`;
}
