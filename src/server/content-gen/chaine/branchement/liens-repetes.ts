/**
 * Une même adresse INTERNE liée deux fois dans le corps : le premier lien reste, les suivants
 * redeviennent du texte. Les liens d'appel à l'action ne sont pas touchés. Module PUR.
 */

import { estLienAppelAction } from "../roles/commun";

const LIEN = /<a\b[^>]*?\shref=(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi;

/** Chemin comparable d'un lien interne (« /x », « /fr/x/ » et l'adresse du site sont le même), sinon `null`. */
function cible(href: string): string | null {
  const chemin = href.trim().replace(/^https?:\/\/(?:www\.)?axion-ia\.com(?=[/?#]|$)/i, "");
  if (!chemin.startsWith("/") || chemin.startsWith("//")) return null;
  return chemin.replace(/^\/fr(?=\/|$)/, "").replace(/\/+(?=[?#]|$)/, "");
}

export function retirerLiensRepetes(html: string): { html: string; retires: number } {
  const vues = new Set<string>();
  let retires = 0;
  const sortie = html.replace(LIEN, (lien: string, _q: string, href: string, texte: string) => {
    const chemin = cible(href);
    if (chemin === null || estLienAppelAction(`/fr${chemin}`)) return lien;
    if (!vues.has(chemin)) {
      vues.add(chemin);
      return lien;
    }
    retires += 1;
    return texte;
  });
  return { html: sortie, retires };
}
