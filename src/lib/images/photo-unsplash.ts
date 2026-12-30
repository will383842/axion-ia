/**
 * Photos Unsplash des articles (F122, décision de la direction du 19/12/2026).
 *
 * Les NOUVEAUX articles reprennent des photos Unsplash, dans le respect des conditions de l'API
 * (https://help.unsplash.com/en/articles/2511245-unsplash-api-guidelines) :
 *   · l'image est servie depuis l'URL `images.unsplash.com` fournie par l'API (hotlink, jamais
 *     recopiée ni resservie par `/_next/image` : sur notre domaine l'optimiseur la téléchargerait
 *     et la servirait lui-même, ce que le hotlink est précisément censé éviter) ;
 *   · seule la largeur change, par le paramètre `w` de l'URL Unsplash (redimensionnement fait par
 *     Unsplash), ce qui garde le poids et le LCP sous contrôle ;
 *   · le crédit « Photo : Nom sur Unsplash » est rendu avec ses deux liens (cf. UnsplashCredit),
 *     ou en texte simple sur une carte déjà cliquable.
 *
 * Module pur : aucune entrée-sortie.
 */

export const HOTE_UNSPLASH_IMAGES = "images.unsplash.com";
const HOTE_UNSPLASH_SITE = "unsplash.com";

/** Vrai pour une URL https d'`images.unsplash.com` (et rien d'autre : pas de sous-domaine déguisé). */
export function estUrlPhotoUnsplash(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url.trim());
    return u.protocol === "https:" && u.hostname.toLowerCase() === HOTE_UNSPLASH_IMAGES;
  } catch {
    return false;
  }
}

/** Vrai pour une adresse https de la page d'un photographe sur unsplash.com. */
export function estUrlPhotographeUnsplash(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url.trim());
    const h = u.hostname.toLowerCase();
    return (
      u.protocol === "https:" && (h === HOTE_UNSPLASH_SITE || h === `www.${HOTE_UNSPLASH_SITE}`)
    );
  } catch {
    return false;
  }
}

export interface CreditPhoto {
  readonly nom: string | null | undefined;
  readonly url?: string | null | undefined;
}

/** Un crédit admis porte le NOM du photographe ET le lien de sa page Unsplash. */
export function creditPhotoComplet(credit: CreditPhoto | null | undefined): boolean {
  if (!credit) return false;
  return (credit.nom ?? "").trim().length > 0 && estUrlPhotographeUnsplash(credit.url);
}

/**
 * Même URL Unsplash à la largeur demandée (le redimensionnement est fait par Unsplash) : `w`, un
 * `q` raisonnable et `fm=jpg` pour un type connu ; `auto=format` est retiré pour que le type ne
 * dépende pas de l'en-tête `Accept`. Toute autre URL est rendue telle quelle.
 */
export function urlUnsplashLargeur(url: string, largeur: number, qualite = 75): string {
  if (!estUrlPhotoUnsplash(url)) return url;
  const u = new URL(url.trim());
  const w = Math.max(100, Math.min(2400, Math.round(largeur)));
  // Paramètres d'origine, sauf ceux que l'on fixe ici (`auto` et `h` retirés, jamais d'en-tête Accept).
  const fixes = new Set(["w", "q", "fm", "fit", "auto", "h"]);
  const garde = [...u.searchParams.entries()].filter(([cle]) => !fixes.has(cle));
  u.search = new URLSearchParams([
    ...garde,
    ["w", String(w)],
    ["q", String(qualite)],
    ["fm", "jpg"],
    ["fit", "max"],
  ]).toString();
  return u.toString();
}

/**
 * Une PHOTO distante d'article peut-elle être affichée sur une carte ? Seule une photo Unsplash au
 * crédit complet l'est (charte : pas de photo de banque tierce hors Unsplash créditée, F122). Tout
 * chemin local et tout autre hôte sont refusés ici ; les fichiers propres aux articles
 * (`/images/articles/`) sont admis à part, par `photoDeCarte`.
 */
export function photoAffichable(
  src: string | null | undefined,
  credit: CreditPhoto | null | undefined,
): boolean {
  const s = (src ?? "").trim();
  return estUrlPhotoUnsplash(s) && creditPhotoComplet(credit);
}
