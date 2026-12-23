/**
 * F129 — Une réécriture ou une régénération garde le SUJET et la PHOTO de l'article.
 * Module PUR : ni Prisma ni BullMQ, pour être testé sans la file.
 */
import { contexteDuBrouillon, type ContexteGeneration } from "./contexte-brouillon";
import { altImagePourLocale } from "@/lib/image-alt-fr";
import { motCleDuJob } from "./mot-cle-du-job";

const texte = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);

export interface SujetReecriture {
  readonly motCle: string | undefined;
  readonly intent: string | undefined;
  readonly templateId: string | undefined;
}

/**
 * Sujet repris pour une réécriture, dans l'ordre : contexte rangé (`resolvedKeyword`), mot-clé du
 * job (`motCleDuJob`), `primaryKeyword` de la sortie précédente, titre de la sortie précédente.
 * Chaîne vide = absente. Intention et gabarit viennent du contexte rangé. Jamais de sélecteur.
 */
export function sujetDeLaReecriture(
  contentType: string,
  inputPayload: Record<string, unknown> | null | undefined,
  prevOutput: Record<string, unknown> | null | undefined,
): SujetReecriture {
  const ctx = contexteDuBrouillon(prevOutput);
  return {
    motCle:
      texte(ctx.resolvedKeyword) ??
      motCleDuJob(contentType, inputPayload, prevOutput) ??
      texte(prevOutput?.["primaryKeyword"]) ??
      texte(prevOutput?.["title"]) ??
      undefined,
    intent: ctx.targetSearchIntent,
    templateId: ctx.templateId,
  };
}

export interface SujetResolu<S> {
  readonly resolvedKeyword: string | undefined;
  /** Intention reprise (contexte rangé ou réécriture) ; absente = celle du job. */
  readonly intentRepris: string | undefined;
  /** Gabarit du contexte rangé d'une réécriture. */
  readonly templateId: string | undefined;
  /** Vrai si le sélecteur a été appelé (première génération sans sujet). */
  readonly selectionne: boolean;
  /** Refresh d'article sans mot-clé : à échouer net, sélecteur non appelé. */
  readonly refreshSansSujet: boolean;
  readonly selected: S | null;
}

/**
 * Résolution du sujet d'un job. Ports injectés : `selectionner` (sélecteur de mot-clé) n'est appelé
 * qu'à la première génération d'un job sans sujet. Réécriture, reprise et refresh ne l'appellent jamais.
 */
export async function resoudreSujet<S>(e: {
  readonly contentType: string;
  readonly inputPayload: Record<string, unknown>;
  readonly prevOutput: Record<string, unknown> | null;
  readonly reecriture: boolean;
  readonly contexteRepris: ContexteGeneration | null;
  readonly estRefreshSansSujet: (motCle: string | undefined) => boolean;
  readonly selectionner: () => Promise<S | null>;
}): Promise<SujetResolu<S>> {
  const sujet =
    e.reecriture && e.contentType !== "blog_from_rss"
      ? sujetDeLaReecriture(e.contentType, e.inputPayload, e.prevOutput)
      : null;
  const resolvedKeyword =
    texte(e.contexteRepris?.resolvedKeyword) ??
    texte(e.inputPayload["primaryKeyword"]) ??
    sujet?.motCle ??
    undefined;
  const intentRepris = e.contexteRepris?.targetSearchIntent ?? sujet?.intent;
  const base = { resolvedKeyword, intentRepris, templateId: sujet?.templateId };
  if (
    !doitSelectionnerUnMotCle({
      reprise: e.contexteRepris !== null,
      reecriture: e.reecriture,
      motCle: resolvedKeyword,
      contentType: e.contentType,
    })
  ) {
    return { ...base, selectionne: false, refreshSansSujet: false, selected: null };
  }
  if (e.estRefreshSansSujet(resolvedKeyword)) {
    return { ...base, selectionne: false, refreshSansSujet: true, selected: null };
  }
  return { ...base, selectionne: true, refreshSansSujet: false, selected: await e.selectionner() };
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

/** Clés `heroImage*` de `outputJsonRaw` pour une photo (écrites dans le brouillon sauvé). */
export function clesPhotoDuBrouillon(photo: PhotoEntete | null): Record<string, unknown> {
  if (!photo) return {};
  return {
    heroImageAssetId: photo.assetId,
    heroImageFilePath: photo.url,
    heroImageAlt: photo.alt,
    heroImageSource: photo.source,
    heroImagePhotographerName: photo.photographerName,
    heroImagePhotographerUrl: photo.photographerUrl,
  };
}

/**
 * Photo de l'article ciblé par une régénération (colonnes `featuredImage*`). Un alt manquant est
 * accepté (remplacé par « Illustration : <titre> ») ; seule l'absence d'URL, ou de crédit pour une
 * photo Unsplash, l'écarte. L'alt repris passe par `altImagePourLocale(alt, titre, "fr")`.
 */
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
  titre: string,
): PhotoEntete | null {
  if (!a) return null;
  return photoEnteteComplete({
    url: a.featuredImage,
    alt: altImagePourLocale(a.featuredImageAltFr, titre, "fr"),
    photographerName: a.featuredImagePhotographerName,
    photographerUrl: a.featuredImagePhotographerUrl,
  });
}

export interface PhotoResolue<H> {
  /** Photo reprise telle quelle (aucune recherche, aucune réservation). */
  readonly reprise: PhotoEntete | null;
  readonly hero: PhotoEntete | H | null;
}

/**
 * Résolution de la photo d'en-tête. Ports injectés : `lireArticle` (article ciblé d'un refresh) et
 * `chercher` (recherche + réservation). Réécriture, reprise de brouillon et refresh reprennent la
 * photo déjà posée ; `chercher` n'est appelé qu'en première génération (ou si rien n'est repris).
 */
export async function resoudrePhoto<H>(e: {
  readonly heroFromRss: boolean;
  readonly reecriture: boolean;
  readonly reprise: boolean;
  readonly prevOutput: Record<string, unknown> | null;
  readonly refreshArticleId: unknown;
  readonly heroKeyword: string | undefined;
  readonly titre: string;
  readonly lireArticle: (id: string) => Promise<Parameters<typeof photoDeLArticle>[0]>;
  readonly chercher: () => Promise<H | null>;
}): Promise<PhotoResolue<H>> {
  let reprise: PhotoEntete | null = null;
  if (!e.heroFromRss) {
    if (e.reecriture || e.reprise) reprise = photoDeLaSortie(e.prevOutput);
    const articleId = texte(e.refreshArticleId);
    if (!reprise && articleId) {
      reprise = photoDeLArticle(await e.lireArticle(articleId), e.titre);
    }
  }
  if (reprise) return { reprise, hero: reprise };
  if (e.heroFromRss || !e.heroKeyword) return { reprise: null, hero: null };
  return { reprise: null, hero: await e.chercher() };
}
