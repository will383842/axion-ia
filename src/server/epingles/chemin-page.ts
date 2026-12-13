// Calcul du chemin de page où une image d'épingle s'affiche (plan § 2.2, `chemin`).
// Le Studio et le site font le MÊME calcul : le site refuse en 422 si les deux diffèrent.
//
// Règle : chemin du `lienZernio`, ou la cible de la 301 si ce chemin est redirigé (#2694 :
// page croisée secteur × prestation → pilier du secteur). Pur : aucune lecture de base.

import { cibleSecteurPrestationVide } from "@/lib/redirections/secteurs-prestations-vides";

export const HOTES_LIEN_SITE = ["axion-ia.com", "www.axion-ia.com"] as const;

export type CheminDepuisLien = {
  /** Chemin d'affichage final (cible de la 301 le cas échéant). */
  chemin: string;
  /** Chemin tel qu'écrit dans le lien (avant 301, sans paramètres). */
  cheminDuLien: string;
  /** Vrai si le chemin du lien est redirigé en 301. */
  redirige: boolean;
};

/** Retire le `/` final (sauf racine) ; ne touche ni la casse ni les accents. */
function sansSlashFinal(p: string): string {
  return p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p;
}

/**
 * `null` si le lien n'est pas une URL https du site (hôte `axion-ia.com`). Les paramètres
 * (`?utm_…`) et l'ancre sont ignorés : seul le chemin compte.
 */
export function cheminDepuisLien(lien: string): CheminDepuisLien | null {
  let url: URL;
  try {
    url = new URL(lien);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (!(HOTES_LIEN_SITE as readonly string[]).includes(url.hostname)) return null;
  if (url.username || url.password || url.port) return null;
  const cheminDuLien = sansSlashFinal(url.pathname);
  const cible = cibleSecteurPrestationVide(cheminDuLien);
  return { chemin: cible ?? cheminDuLien, cheminDuLien, redirige: cible !== null };
}
