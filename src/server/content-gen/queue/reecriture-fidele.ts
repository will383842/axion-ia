/**
 * F129 — Une réécriture ou une régénération garde le SUJET et la PHOTO de l'article.
 * Module PUR : ni Prisma ni BullMQ, pour être testé sans la file.
 */
import { contexteDuBrouillon } from "./contexte-brouillon";
import { motCleDuJob } from "./mot-cle-du-job";

const texte = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);

export interface SujetReecriture {
  readonly motCle: string | undefined;
  readonly intent: string | undefined;
  readonly templateId: string | undefined;
}

/**
 * Sujet repris pour une réécriture : mot-clé du job (`motCleDuJob`), à défaut le titre de la
 * sortie précédente ; intention et gabarit du contexte rangé s'ils existent. Jamais de sélecteur.
 */
export function sujetDeLaReecriture(
  contentType: string,
  inputPayload: Record<string, unknown> | null | undefined,
  prevOutput: Record<string, unknown> | null | undefined,
): SujetReecriture {
  const ctx = contexteDuBrouillon(prevOutput);
  return {
    motCle:
      motCleDuJob(contentType, inputPayload, prevOutput) ??
      texte(prevOutput?.["title"]) ??
      undefined,
    intent: ctx.targetSearchIntent,
    templateId: ctx.templateId,
  };
}

/** Le sélecteur de mot-clé ne tourne qu'à la première génération d'un job sans sujet. */
export function doitSelectionnerUnMotCle(p: {
  readonly reprise: boolean;
  readonly reecriture: boolean;
  readonly motCle: string | undefined;
  readonly contentType: string;
}): boolean {
  return !p.reprise && !p.reecriture && !p.motCle && p.contentType !== "blog_from_rss";
}

export interface PhotoEntete {
  readonly source: "unsplash" | "image-bank";
  readonly url: string;
  readonly alt: string;
  readonly assetId: string | null;
  readonly photographerName: string | null;
  readonly photographerUrl: string | null;
}

/** Photo d'en-tête déjà posée, complète ou rien : url, alt, et crédit complet pour Unsplash. */
export function photoEnteteComplete(champs: {
  readonly url?: unknown;
  readonly alt?: unknown;
  readonly source?: unknown;
  readonly assetId?: unknown;
  readonly photographerName?: unknown;
  readonly photographerUrl?: unknown;
}): PhotoEntete | null {
  const url = texte(champs.url);
  const alt = texte(champs.alt);
  if (!url || !alt) return null;
  const nom = texte(champs.photographerName);
  const lien = texte(champs.photographerUrl);
  const unsplash = champs.source === "unsplash" || /(^|\/\/)images\.unsplash\.com\//.test(url);
  if (unsplash) {
    if (!nom || !lien) return null;
    return {
      source: "unsplash",
      url,
      alt,
      assetId: null,
      photographerName: nom,
      photographerUrl: lien,
    };
  }
  return {
    source: "image-bank",
    url,
    alt,
    assetId: texte(champs.assetId),
    photographerName: null,
    photographerUrl: null,
  };
}

/** Photo portée par la sortie précédente (clés `heroImage*` de `outputJsonRaw`). */
export function photoDeLaSortie(
  prev: Record<string, unknown> | null | undefined,
): PhotoEntete | null {
  if (!prev) return null;
  return photoEnteteComplete({
    url: prev["heroImageFilePath"],
    alt: prev["heroImageAlt"],
    source: prev["heroImageSource"],
    assetId: prev["heroImageAssetId"],
    photographerName: prev["heroImagePhotographerName"],
    photographerUrl: prev["heroImagePhotographerUrl"],
  });
}

/** Photo de l'article ciblé par une régénération (colonnes `featuredImage*`). */
export function photoDeLArticle(
  a:
    | {
        readonly featuredImage?: string | null;
        readonly featuredImageAltFr?: string | null;
        readonly featuredImagePhotographerName?: string | null;
        readonly featuredImagePhotographerUrl?: string | null;
      }
    | null
    | undefined,
): PhotoEntete | null {
  if (!a) return null;
  return photoEnteteComplete({
    url: a.featuredImage,
    alt: a.featuredImageAltFr,
    photographerName: a.featuredImagePhotographerName,
    photographerUrl: a.featuredImagePhotographerUrl,
  });
}
