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

/** Hôtes du site : seuls ceux-ci sont acceptés en URL absolue, jamais un autre domaine. */
const HOTES_SITE: ReadonlyArray<string> = ["axion-ia.com", "www.axion-ia.com"];

/**
 * Chemin canonique d'un lien interne (« /fr/x »), ou null si ce n'en est pas un. Une URL absolue
 * n'est acceptée que sur l'hôte du site (axion-ia.com) ; un autre domaine donne null.
 */
export function normaliserLienInterne(lien: string): string | null {
  let chemin = lien.trim();
  const absolu = /^(?:https?:)?\/\/([^/?#:]+)(?::\d+)?/i.exec(chemin);
  if (absolu !== null) {
    if (!HOTES_SITE.includes((absolu[1] ?? "").toLowerCase())) return null;
    chemin = chemin.slice(absolu[0].length);
  }
  chemin = chemin.replace(/[?#].*$/, "");
  if (chemin.length > 1) chemin = chemin.replace(/\/+$/, "");
  return /^\/fr(\/|$)/.test(chemin) ? chemin : null;
}

/** Mots vides français : ils ne disent rien du sujet et ne comptent jamais dans la proximité. */
const MOTS_VIDES: ReadonlySet<string> = new Set([
  "comment",
  "pour",
  "avec",
  "dans",
  "votre",
  "vos",
  "notre",
  "nos",
  "entreprise",
  "entreprises",
  "quel",
  "quelle",
  "quels",
  "quelles",
  "faire",
  "etre",
  "sont",
  "cette",
  "ces",
  "tout",
  "tous",
  "plus",
  "moins",
  "sans",
  "sous",
  "chez",
  "vers",
  "mais",
  "donc",
  "ainsi",
  "leur",
  "leurs",
  "quoi",
  "quand",
  "pourquoi",
  "guide",
  "meilleur",
  "meilleurs",
  "meilleure",
]);

/** Sigles courts qui comptent malgré leur longueur. */
const SIGLES_COURTS: ReadonlySet<string> = new Set(["ia", "rh", "pme", "tpe", "eti"]);

function motsDe(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/[^a-z0-9]+/)
      .filter((m) => (m.length >= 4 && !MOTS_VIDES.has(m)) || SIGLES_COURTS.has(m)),
  );
}

/**
 * Les chemins les plus proches du titre, sans doublon, à égalité par ordre alphabétique : résultat
 * stable. Score d'une page = nombre de MOTS DISTINCTS du titre retrouvés dans ses requêtes (union) ;
 * jamais la somme des recoupements requête par requête. Page sans recoupement = écartée.
 */
export function pagesProchesDuTitre(
  carte: ReadonlyMap<string, string>,
  titre: string,
  max: number = PAGES_REELLES_MAX,
): string[] {
  const motsTitre = motsDe(titre);
  const retrouves = new Map<string, Set<string>>();
  for (const [requete, url] of carte) {
    const chemin = normaliserLienInterne(url);
    if (chemin === null || hrefInterdit(chemin)) continue;
    for (const m of motsDe(requete)) {
      if (!motsTitre.has(m)) continue;
      let ens = retrouves.get(chemin);
      if (ens === undefined) retrouves.set(chemin, (ens = new Set()));
      ens.add(m);
    }
  }
  return [...retrouves.entries()]
    .map(([chemin, ens]) => [chemin, ens.size] as const)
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
  // Seul le chemin canonique est gardé : une URL absolue du site redevient « /fr/… ».
  // Dédoublonné : « /fr/a » et « https://axion-ia.com/fr/a/ » ne donnent qu'un lien.
  const vus = new Set<string>();
  for (const l of liens) {
    const c = normaliserLienInterne(l);
    if (c !== null && permis.has(c)) vus.add(c);
  }
  return [...vus];
}
