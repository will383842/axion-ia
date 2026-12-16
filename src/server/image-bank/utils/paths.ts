// Template : src/server/image-bank/utils/paths.ts
//
// Helpers de manipulation des chemins/URLs d'image. Centralise les transformations
// `image-lg.webp` ↔ `image-md.webp` ↔ AVIF répétées dans 3+ services.

import os from "node:os";
import path from "node:path";

import {
  DOWNLOAD_SEGMENT,
  GALLERY_SEGMENT,
  STORAGE_URL_PREFIX,
  type ImageBankLocale,
} from "../constants";

/** Variant cible disponible. */
export type VariantTarget = "sm" | "md" | "lg" | "xl" | "thumbnail" | "avif-md" | "avif-lg";

/**
 * Convertit un chemin de variant vers un autre.
 *
 * Exemples :
 *   variantPathFor("/image-bank/abc/image-lg.webp", "md")     → "/image-bank/abc/image-md.webp"
 *   variantPathFor("/image-bank/abc/image-lg.webp", "avif-md") → "/image-bank/abc/image-md.avif"
 *   variantPathFor("/image-bank/abc/image-lg.webp", "thumbnail") → "/image-bank/abc/thumb.webp"
 */
export function variantPathFor(filePath: string, target: VariantTarget): string {
  const ext = target.startsWith("avif") ? "avif" : "webp";
  const baseName =
    target === "thumbnail"
      ? "thumb"
      : target === "avif-md"
        ? "image-md"
        : target === "avif-lg"
          ? "image-lg"
          : `image-${target}`;
  return filePath.replace(/image-(sm|md|lg|xl)\.(webp|avif|jpg|jpeg|png)$/, `${baseName}.${ext}`);
}

/**
 * Absolutise une URL relative en utilisant `SITE_URL` du caller.
 * Préserve les URLs déjà absolues.
 */
export function absoluteUrl(siteUrl: string, path: string): string {
  if (path.startsWith("http")) return path;
  return `${siteUrl}${path.startsWith("/") ? "" : "/"}${path}`;
}

// ─── Verrou de contenu dans l'URL (D3 Will) ──────────────────────────────────
//
// Décision D3 : une image peut être servie avec un cache d'UN AN en `immutable`
// À CONDITION que son adresse change quand son contenu change. Sans empreinte,
// l'adresse est stable : un cache long y figerait l'ancienne image.
//
// L'empreinte est donc portée par l'URL (`?v=…`) et dérivée de données DÉJÀ en
// base, sans migration : `ImageAsset.fileHash` (SHA-256 de l'original, présent
// pour tout upload admin) ou, à défaut, `updatedAt` (images seedées). Les deux
// changent avec le contenu ; `fileHash` est simplement plus précis.

/**
 * Marqueur posé par la réception dans le dossier d'une image d'ÉPINGLE. Il évite une requête en
 * base pour toutes les autres images : sans marqueur, la route `/image-bank` reste sur disque.
 */
export const MARQUEUR_EPINGLE = ".epingle";

/** Cache long : UNIQUEMENT pour une URL qui porte une empreinte de contenu. */
export const IMAGE_CACHE_IMMUTABLE = "public, max-age=31536000, immutable";

/** Cache court : anciennes URLs sans empreinte, dont l'adresse ne change pas. */
export const IMAGE_CACHE_COURT = "public, max-age=3600";

/** Champs suffisants pour dériver une empreinte stable (déjà chargés en base). */
export type ImageVersionSource = {
  fileHash?: string | null;
  updatedAt?: Date | string | null;
};

/**
 * Empreinte courte et stable d'une image.
 *
 * `fileHash` est un SHA-256 : on en garde 12 caractères (48 bits), largement
 * assez pour distinguer deux contenus, assez court pour rester lisible.
 * Repli sur `updatedAt` en base 36 quand l'image n'a pas de hash (seed).
 * Renvoie `null` si aucune source fiable n'est disponible : l'appelant produit
 * alors l'URL nue, servie en cache court.
 */
export function imageVersionFor(image: ImageVersionSource): string | null {
  const hash = image.fileHash?.trim();
  if (hash) return hash.slice(0, 12).toLowerCase();

  if (image.updatedAt) {
    const date = image.updatedAt instanceof Date ? image.updatedAt : new Date(image.updatedAt);
    const ms = date.getTime();
    if (Number.isFinite(ms)) return ms.toString(36);
  }
  return null;
}

/** Ajoute `?v=<empreinte>` à une URL (respecte une query existante). */
export function withImageVersion(url: string, version: string | null): string {
  if (!version) return url;
  return `${url}${url.includes("?") ? "&" : "?"}v=${encodeURIComponent(version)}`;
}

/** URL absolue d'un fichier image, verrouillée par l'empreinte de l'image. */
export function versionedImageUrl(
  siteUrl: string,
  filePath: string,
  image: ImageVersionSource,
): string {
  return withImageVersion(absoluteUrl(siteUrl, filePath), imageVersionFor(image));
}

/**
 * `Cache-Control` de la réponse qui sert un fichier image.
 *
 * La décision dépend de la PRÉSENCE d'une empreinte `v` dans l'URL, jamais de
 * l'hôte ni du fichier : une adresse versionnée peut être immuable (son contenu
 * ne changera pas sans nouvelle adresse), une adresse nue doit rester courte.
 */
export function imageCacheControl(url: string | URL): string {
  let searchParams: URLSearchParams;
  try {
    searchParams = (typeof url === "string" ? new URL(url, "http://localhost") : url).searchParams;
  } catch {
    return IMAGE_CACHE_COURT;
  }
  return searchParams.get("v")?.trim() ? IMAGE_CACHE_IMMUTABLE : IMAGE_CACHE_COURT;
}

/** Page URL absolue d'une image (détail). */
export function pageUrlFor(siteUrl: string, locale: ImageBankLocale, slug: string): string {
  return `${siteUrl}/${locale}/${GALLERY_SEGMENT[locale]}/${slug}`;
}

/** URL absolue du téléchargement watermarké. */
export function downloadUrlFor(siteUrl: string, locale: ImageBankLocale, slug: string): string {
  return `${siteUrl}/${locale}/${GALLERY_SEGMENT[locale]}/${slug}/${DOWNLOAD_SEGMENT[locale]}`;
}

/**
 * URL absolue de la galerie index.
 *
 * G0 — PAS de barre finale : `/fr/galerie/` répond 308 vers `/fr/galerie`.
 * Un plan du site (ou un canonical/JSON-LD) doit déclarer l'URL finale servie
 * en 200, jamais la redirection.
 */
export function galleryIndexUrlFor(siteUrl: string, locale: ImageBankLocale): string {
  return `${siteUrl}/${locale}/${GALLERY_SEGMENT[locale]}`;
}

/**
 * Convertit un chemin de fichier local en URL publique servable.
 *
 * 🔴 RECTIFIÉ le 2026-08-16 — GEO-094 (audit GEO/AEO du 2026-08-14, lot 18).
 *
 * L'implémentation précédente retirait le préfixe `public/` et ajoutait un `/`.
 * Ça marche en développement, où le stockage est `public/image-bank/…`. En
 * production, le stockage est un volume Docker `/var/data/image-bank/…`, qui
 * n'est pas sous `public/` : le chemin ressortait donc **inchangé, avec un `/`
 * de plus** → `//var/data/image-bank/<uuid>/image-lg.webp`.
 *
 * Un `//` de tête n'est pas un chemin : c'est une **URL protocole-relative**.
 * Le navigateur la résout en `https://var/data/…`, un hôte qui n'existe pas.
 * Autrement dit, les images téléversées depuis la console n'ont jamais pu
 * s'afficher en production. Le symptôme avait déjà été contourné à la main dans
 * `resolveAdminThumbSrc` le 2026-08-02, sans que la cause soit corrigée ici.
 *
 * 🔑 La forme servable est la même dans les deux environnements :
 * `/image-bank/<uuid>/<fichier>` — c'est ce que reconstruisent déjà TOUS les
 * consommateurs publics (galerie, carrousel presse, page détail), préfixé par
 * `IMAGE_BANK_CDN_URL` quand il est défini. On produit donc directement cette
 * forme, quelle que soit la racine de stockage.
 *
 * ⚠️ Côté infrastructure, `/image-bank/*` doit être servi depuis le volume
 * (Caddy ou CDN). C'est hors du dépôt, et c'est le prérequis de tout ce qui
 * précède.
 */
export function publicUrlFromLocalPath(filePath: string): string {
  const normalise = filePath.replace(/\\/g, "/");
  // On repart des DEUX derniers segments (`<uuid>/<fichier>`) : c'est
  // l'invariant du pipeline d'import, indépendant de la racine de stockage.
  const segments = normalise.split("/").filter(Boolean);
  const fichier = segments[segments.length - 1];
  const dossier = segments[segments.length - 2];
  if (fichier && dossier) {
    return `${STORAGE_URL_PREFIX}/${dossier}/${fichier}`;
  }
  // Repli : chemin inattendu (moins de deux segments) — on ne fabrique pas une
  // URL au hasard, on conserve l'ancien comportement.
  return "/" + normalise.replace(/^public\//, "");
}

/** Storage base path selon NODE_ENV (dev = public/, prod = S3 ou /var/data). */
export function getStorageBasePath(): string {
  if (process.env.NODE_ENV === "production") {
    // `?.trim() ||` et non `??` : une variable DÉFINIE mais VIDE (cas courant
    // quand on déclare la clé sans valeur dans un panneau de configuration)
    // n'est pas `null`, donc `??` la laissait passer et la racine devenait la
    // chaîne vide. Défaut trouvé par la garde en écrivant ce correctif.
    return process.env.IMAGE_BANK_STORAGE_PATH?.trim() || "/var/data/image-bank";
  }
  return `public${STORAGE_URL_PREFIX}`;
}

/**
 * Dossier technique de l'import en masse, sous la racine de stockage.
 *
 * La route d'import (conteneur app) y dépose le fichier reçu ; le worker
 * (autre conteneur) le lit puis le supprime. Les deux ne partagent pas
 * `os.tmpdir()` : en production le dossier vit donc sur le volume commun.
 * Il n'est jamais servi : la route `/image-bank/[id]/[file]` n'accepte qu'un uuid.
 */
export const MARQUEUR_IMPORT_TMP = ".import-tmp";

/** Production : `<racine>/.import-tmp` ; sinon `os.tmpdir()/axion-image-bank`. */
export function getImportTmpDir(): string {
  if (process.env.NODE_ENV === "production") {
    return path.posix.join(getStorageBasePath(), MARQUEUR_IMPORT_TMP);
  }
  return path.join(os.tmpdir(), "axion-image-bank");
}

/**
 * Vrai si `chemin` est un fichier situé directement dans le dossier d'import.
 * Refuse tout segment `..` (avant normalisation), le dossier lui-même et un
 * chemin relatif : le worker ne lit ni ne supprime rien d'autre.
 */
export function cheminImportTmpAutorise(chemin: string): boolean {
  if (!chemin || !path.isAbsolute(chemin)) return false;
  if (chemin.split(/[\\/]/).includes("..")) return false;
  const dossier = path.resolve(getImportTmpDir());
  const cible = path.resolve(chemin);
  return path.dirname(cible) === dossier;
}

/**
 * Résout l'URL d'affichage d'une miniature admin (audit UX 2026-08 — la console
 * n'affichait AUCUNE vraie image nulle part, un carré gris partout, sur une
 * bibliothèque de 200+ images choisies à l'aveugle par titre/slug).
 *
 * Gère les deux familles de stockage déjà en place côté public (`GalleryGrid`) :
 *   - UUID-based (upload admin, Docker volume ou CDN) : `thumbnailPath`/`filePath`
 *     commencent par `/image-bank` → préfixés par `IMAGE_BANK_CDN_URL` (vide en
 *     dev → chemin relatif servi par le même serveur).
 *   - Slug-based (images seedées dans `public/images/…`) : chemin relatif sans
 *     slash de tête → normalisé avec un slash unique.
 *
 * Priorité `thumbnailPath` (variant Sharp basse résolution, ~300px, généré au
 * pipeline d'import) → repli sur `filePath` (image principale) si la miniature
 * n'a pas encore été générée → `null` si aucune des deux n'existe (import en
 * échec ou en cours) : dans ce cas l'appelant garde le placeholder gris.
 */
export function resolveAdminThumbSrc(
  image: { id: string; thumbnailPath?: string | null; filePath?: string | null },
  baseUrl: string = process.env.IMAGE_BANK_CDN_URL ?? "",
): string | null {
  // 🔴 Vérifié en production le 2026-08-02 : pour les images SEEDÉES sous
  // `public/images/…`, la base référence un `thumbnailPath` en `-thumb.webp`
  // que le disque ne porte PAS — le fichier n'a jamais été généré. Résultat :
  // 404 sur les 288 vignettes de la console, alors que l'image principale
  // répond 200 au même dossier. On préfère donc `filePath` pour cette famille.
  //
  // La famille UUID (upload admin) garde la priorité à `thumbnailPath` : son
  // variant Sharp existe bel et bien, et sert précisément à ne pas charger
  // l'original dans une liste.
  const estSeedee = (p: string): boolean =>
    !p.startsWith("/image-bank") && !p.includes("/var/data/") && !p.startsWith("//");
  const candidat = image.thumbnailPath ?? null;
  const path =
    candidat !== null && estSeedee(candidat)
      ? (image.filePath ?? candidat)
      : (candidat ?? image.filePath);
  if (!path) return null;
  if (path.startsWith("/image-bank")) return `${baseUrl}${path}`;
  // Upload admin en PROD : `publicUrlFromLocalPath` a stocké le chemin DISQUE
  // du volume (`//var/data/image-bank/…`), qui n'est pas une URL servable.
  // On reconstruit l'URL comme le fait la galerie publique (`GalleryGrid`,
  // motif prouvé en prod) : `{CDN}/image-bank/{uuid}/…` — `thumb.webp` vit
  // dans le même dossier que les variants servis.
  if (path.includes("/var/data/") || path.startsWith("//")) {
    return `${baseUrl}/image-bank/${image.id}/thumb.webp`;
  }
  return path.startsWith("/") ? path : `/${path}`;
}
