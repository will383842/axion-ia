// Bouton général des avis (chantier Avis, lot L1) — marche / arrêt de TOUS les avis.
//
// Réglage `SiteSetting` clé `avis.affichage` = { actif, modifieLe, modifiePar }.
// Règles de sûreté : clé absente = ÉTEINT ; erreur de base = ÉTEINT ; build
// (stub.invalid) = ÉTEINT. On ne montre jamais d'avis « par défaut ».
// Cache mémoire 30 s par processus (`viderCacheInterrupteur()` à chaque bascule).

import { prisma } from "@/lib/prisma";

export const CLE_AFFICHAGE_AVIS = "avis.affichage";
export const CLE_LIEN_GOOGLE_AVIS = "avis.lienGoogle";

const TTL_MS = 30 * 1000;
let cacheAffichage: { at: number; actif: boolean } | null = null;

function isStubBuild(): boolean {
  return process.env.DATABASE_URL?.includes("stub.invalid") ?? false;
}

/** Vrai seulement si le bouton a été allumé explicitement. Jamais d'exception. */
export async function lireAffichageAvis(): Promise<boolean> {
  if (isStubBuild()) return false;
  if (cacheAffichage && Date.now() - cacheAffichage.at < TTL_MS) return cacheAffichage.actif;
  try {
    const ligne = await prisma.siteSetting.findUnique({ where: { key: CLE_AFFICHAGE_AVIS } });
    const valeur = ligne?.value as { actif?: unknown } | null | undefined;
    const actif = valeur?.actif === true;
    cacheAffichage = { at: Date.now(), actif };
    return actif;
  } catch {
    // Base indisponible : éteint, et on ne garde pas cette réponse en cache.
    return false;
  }
}

/**
 * Variante stricte pour les routes qui doivent distinguer « éteint » de « panne » (sitemap-avis :
 * 503 et non 404). Même règle que `lireAffichageAvis`, mais l'erreur de base REMONTE.
 */
export async function lireAffichageAvisStrict(): Promise<boolean> {
  if (isStubBuild()) return false;
  if (cacheAffichage && Date.now() - cacheAffichage.at < TTL_MS) return cacheAffichage.actif;
  const ligne = await prisma.siteSetting.findUnique({ where: { key: CLE_AFFICHAGE_AVIS } });
  const valeur = ligne?.value as { actif?: unknown } | null | undefined;
  const actif = valeur?.actif === true;
  cacheAffichage = { at: Date.now(), actif };
  return actif;
}

/** Lien d'avis de la fiche Google (vide = pas de bouton). Jamais d'exception. */
export async function lireLienAvisGoogle(): Promise<string> {
  if (isStubBuild()) return "";
  try {
    const ligne = await prisma.siteSetting.findUnique({ where: { key: CLE_LIEN_GOOGLE_AVIS } });
    const url = (ligne?.value as { url?: unknown } | null | undefined)?.url;
    return typeof url === "string" ? (validerLienGoogle(url) ?? "") : "";
  } catch {
    return "";
  }
}

/**
 * Lien accepté : adresse https complète d'un hôte Google (g.page, goo.gl, maps.app.goo.gl, google.com et sous-domaines). Vide → "" (bouton absent). Sinon `null`
 * (refus). Rend l'adresse normalisée.
 */
export function validerLienGoogle(brut: string): string | null {
  const texte = brut.trim();
  if (texte === "") return "";
  if (texte.length > 500) return null;
  try {
    const u = new URL(texte);
    if (u.protocol !== "https:" || !u.hostname.includes(".") || u.username || u.password) {
      return null;
    }
    if (!hoteGoogleAutorise(u.hostname)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

const HOTES_GOOGLE_EXACTS = ["g.page", "maps.app.goo.gl", "goo.gl", "google.com"];

/** Hôte exact de la liste, ou sous-domaine de google.com (jamais « evilgoogle.com »). */
function hoteGoogleAutorise(hote: string): boolean {
  const h = hote.toLowerCase();
  return HOTES_GOOGLE_EXACTS.includes(h) || h.endsWith(".google.com");
}

/** Vide le cache mémoire (bascule du bouton, tests). */
export function viderCacheInterrupteur(): void {
  cacheAffichage = null;
}
