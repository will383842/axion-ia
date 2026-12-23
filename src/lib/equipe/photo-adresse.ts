/**
 * Adresse lisible de la photo publique d'un collaborateur : module PUR (aucun accès base ni disque).
 *
 * Forme : `/equipe/photo/<slug>-<collaboratrice|collaborateur>-axion-ia-<version>-l2-<largeur>.<format>`,
 * hors de `/api/`. La version (8 premiers caractères du jeton de la photo) change à chaque remplacement ;
 * le mot suit l'accord choisi par la personne ; `l2` marque la version du logo incrusté : une adresse neuve
 * oblige les moteurs à renouveler la vignette. Interrupteur `equipe.logo_photo` allumé : l'adresse est celle
 * avec `l2` et l'ancienne forme redirige en 301 vers elle ; éteint : l'adresse est celle d'avant (sans `l2`),
 * et la forme `l2` redirige en 302 vers elle.
 */
import type { Accord } from "./types";

export type LargeurAdressePhoto = 1024 | 640 | 256;
export type FormatAdressePhoto = "avif" | "webp";

export function motPhoto(accord: Accord): "collaboratrice" | "collaborateur" {
  return accord === "f" ? "collaboratrice" : "collaborateur";
}

export function versionPhoto(jeton: string): string {
  return jeton.slice(0, 8);
}

/** Accord de la photo : `commun.presenteeComme` des réponses de la personne, sinon neutre. */
export function accordPourPhoto(categoryAnswers: unknown): Accord {
  if (typeof categoryAnswers !== "object" || categoryAnswers === null) return "n";
  const commun = (categoryAnswers as { commun?: unknown }).commun;
  if (typeof commun !== "object" || commun === null) return "n";
  const choix = (commun as { presenteeComme?: unknown }).presenteeComme;
  if (choix === "collaboratrice") return "f";
  if (choix === "collaborateur") return "m";
  return "n";
}

/** Marqueur de version du logo dans le nom du fichier servi. */
export const MARQUEUR_LOGO_ADRESSE = "l2";

/**
 * Le logo n'est incrusté que dans les grandes variantes 4/5 (1024 et 640), lues par Google Images et Bing
 * Images. La vignette carrée 256 est affichée à 28, 64 et 200 px, ou recadrée dans une arche : le logo y
 * serait coupé ou illisible, elle est donc toujours servie SANS logo.
 */
export function logoPourLargeur(largeur: LargeurAdressePhoto, avecLogo: boolean): boolean {
  return avecLogo && largeur !== 256;
}

/**
 * Adresse publique de la photo. `avecLogo` = état de l'interrupteur `equipe.logo_photo`, lu UNE fois côté
 * serveur par l'appelant : allumé, l'adresse porte `l2` ; éteint (ou état inconnu), c'est l'adresse d'avant.
 */
export function adressePhoto(
  e: { slug: string; accord: Accord; jeton: string },
  largeur: LargeurAdressePhoto,
  format: FormatAdressePhoto,
  avecLogo: boolean = false,
): string {
  return logoPourLargeur(largeur, avecLogo)
    ? `/equipe/photo/${e.slug}-${motPhoto(e.accord)}-axion-ia-${versionPhoto(e.jeton)}-${MARQUEUR_LOGO_ADRESSE}-${largeur}.${format}`
    : adressePhotoAncienne(e, largeur, format);
}

/** Ancienne forme de l'adresse (sans marqueur) : ne sert qu'à la redirection et à la purge des caches. */
export function adressePhotoAncienne(
  e: { slug: string; accord: Accord; jeton: string },
  largeur: LargeurAdressePhoto,
  format: FormatAdressePhoto,
): string {
  return `/equipe/photo/${e.slug}-${motPhoto(e.accord)}-axion-ia-${versionPhoto(e.jeton)}-${largeur}.${format}`;
}

export const NOM_PHOTO =
  /^([a-z0-9]+(?:-[a-z0-9]+)*)-(collaboratrice|collaborateur)-axion-ia-([a-f0-9]{8})(-l2)?-(1024|640|256)\.(avif|webp)$/;

export interface NomPhotoAnalyse {
  slug: string;
  mot: "collaboratrice" | "collaborateur";
  version: string;
  largeur: LargeurAdressePhoto;
  format: FormatAdressePhoto;
  /** Vrai si le nom porte le marqueur `l2` (adresse actuelle) ; faux = ancienne adresse. */
  logo: boolean;
}

export function analyserNomPhoto(nom: string): NomPhotoAnalyse | null {
  const m = NOM_PHOTO.exec(nom);
  if (!m) return null;
  return {
    slug: m[1] as string,
    mot: m[2] as NomPhotoAnalyse["mot"],
    version: m[3] as string,
    largeur: Number(m[5]) as LargeurAdressePhoto,
    format: m[6] as FormatAdressePhoto,
    logo: m[4] === "-l2",
  };
}
