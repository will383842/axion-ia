/**
 * Lot 6 · Vraies pages du site (module PUR : aucune entrée-sortie, aucune variable d'environnement).
 *
 * - `pagesProchesDuTitre` : jusqu'à 40 chemins `/fr/…` du site, les plus proches du titre, tirés de la
 *   carte des requêtes (requête normalisée → URL propriétaire). Jamais /appel, jamais /en.
 * - `normaliserLienInterne` / `retirerLiensHorsListe` : le code retire tout lien interne qui n'est
 *   pas dans la liste autorisée, sans jamais abandonner le contenu.
 */

import { hrefInterdit } from "./commun";

export const PAGES_REELLES_MAX = 40;

/** Chemin canonique d'un lien interne (« /fr/x »), ou null si ce n'en est pas un. */
export function normaliserLienInterne(lien: string): string | null {
  let chemin = lien.trim();
  chemin = chemin.replace(/^https?:\/\/[^/]+/i, "");
  chemin = chemin.replace(/[?#].*$/, "");
  if (chemin.length > 1) chemin = chemin.replace(/\/+$/, "");
  return /^\/fr(\/|$)/.test(chemin) ? chemin : null;
}

function motsDe(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/[^a-z0-9]+/)
      .filter((m) => m.length >= 4),
  );
}

/**
 * Les chemins les plus proches du titre (recoupement de mots avec les requêtes de la page), sans
 * doublon, à égalité par ordre alphabétique : résultat stable. Page sans recoupement = écartée.
 */
export function pagesProchesDuTitre(
  carte: ReadonlyMap<string, string>,
  titre: string,
  max: number = PAGES_REELLES_MAX,
): string[] {
  const motsTitre = motsDe(titre);
  const score = new Map<string, number>();
  for (const [requete, url] of carte) {
    const chemin = normaliserLienInterne(url);
    if (chemin === null || hrefInterdit(chemin)) continue;
    let commun = 0;
    for (const m of motsDe(requete)) if (motsTitre.has(m)) commun += 1;
    if (commun === 0) continue;
    score.set(chemin, (score.get(chemin) ?? 0) + commun);
  }
  return [...score.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, Math.max(0, max))
    .map(([chemin]) => chemin);
}

/** Garde seulement les liens de la liste autorisée (comparaison sur le chemin canonique). */
export function retirerLiensHorsListe(
  liens: ReadonlyArray<string>,
  autorises: ReadonlyArray<string>,
): string[] {
  const permis = new Set(
    autorises.map(normaliserLienInterne).filter((c): c is string => c !== null),
  );
  return liens.filter((l) => {
    const c = normaliserLienInterne(l);
    return c !== null && permis.has(c);
  });
}
