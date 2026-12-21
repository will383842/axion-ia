/**
 * Lot 6 · Vraies pages du site (module PUR : aucune entrée-sortie, aucune variable d'environnement).
 *
 * Interrupteur `CONTENU_PAGES_REELLES_V1` : lu dans `../branchement/pages-reelles-env.ts` (ce module reste pur).
 * Actif, les hôtes viennent de NEXT_PUBLIC_SITE_URL (`hotes`) et les pages sont croisées avec les routes vivantes
 * (`existe`, branché sur `pageExiste`, copie TS de celui du lot 5 : branchement/page-existe.ts). Éteint : comportement d'avant.
 *
 * - `pagesProchesDuTitre` : jusqu'à 40 chemins `/fr/…` du site, les plus proches du titre, tirés de la
 *   carte des requêtes (requête normalisée → URL propriétaire). Jamais /appel, jamais /en.
 * - `normaliserLienInterne` / `retirerLiensHorsListe` : le code retire tout lien interne qui n'est
 *   pas dans la liste autorisée, sans jamais abandonner le contenu.
 */

import { estLienAppelAction, hrefInterdit } from "./commun";

export const PAGES_REELLES_MAX = 40;

/** Hôtes d'origine : seuls ceux-ci sont acceptés en URL absolue, jamais un autre domaine. */
export const HOTES_DEFAUT: ReadonlyArray<string> = ["axion-ia.com", "www.axion-ia.com"];

/** Hôtes d'un site (avec et sans « www. ») ; URL absente ou illisible : liste d'origine. */
export function hotesDepuisUrl(url: string | undefined): ReadonlyArray<string> {
  const brut = url?.trim();
  if (!brut) return HOTES_DEFAUT;
  try {
    const hote = new URL(brut).hostname.toLowerCase().replace(/^www\./, "");
    return hote ? [hote, `www.${hote}`] : HOTES_DEFAUT;
  } catch {
    return HOTES_DEFAUT;
  }
}

/**
 * Chemin canonique d'un lien interne (« /fr/x »), ou null si ce n'en est pas un. Une URL absolue
 * n'est acceptée que sur l'hôte du site (axion-ia.com) ; un autre domaine donne null.
 */
export function normaliserLienInterne(
  lien: string,
  hotes: ReadonlyArray<string> = HOTES_DEFAUT,
): string | null {
  let chemin = lien.trim();
  const absolu = /^(?:https?:)?\/\/([^/?#:]+)(?::\d+)?/i.exec(chemin);
  if (absolu !== null) {
    if (!hotes.includes((absolu[1] ?? "").toLowerCase())) return null;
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
  /** Contrôle d'existence (routes vivantes) ; absent = aucune vérification (comportement d'avant). */
  existe?: (chemin: string) => boolean,
  hotes: ReadonlyArray<string> = HOTES_DEFAUT,
): string[] {
  const motsTitre = motsDe(titre);
  const retrouves = new Map<string, Set<string>>();
  for (const [requete, url] of carte) {
    const chemin = normaliserLienInterne(url, hotes);
    if (chemin === null || hrefInterdit(chemin)) continue;
    if (existe !== undefined && !existe(chemin)) continue;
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
  hotes: ReadonlyArray<string> = HOTES_DEFAUT,
): string[] {
  const permis = new Set(
    autorises.map((a) => normaliserLienInterne(a, hotes)).filter((c): c is string => c !== null),
  );
  // Seul le chemin canonique est gardé : une URL absolue du site redevient « /fr/… ».
  // Dédoublonné : « /fr/a » et « https://axion-ia.com/fr/a/ » ne donnent qu'un lien.
  const vus = new Set<string>();
  for (const l of liens) {
    const c = normaliserLienInterne(l, hotes);
    if (c !== null && permis.has(c)) vus.add(c);
  }
  return [...vus];
}

/** B13 exige 3 liens internes distincts (réglage `liensInternesMin` de la porte, 3 par défaut). */
export const LIENS_INTERNES_MIN = 3;

/**
 * Complète la liste de liens du brief jusqu'à `min` liens utilisables, sans jamais en retirer.
 * Candidats pris dans l'ordre donné (liens du plan, puis pages réelles du site proches du titre) :
 * jamais un lien interdit (/appel…) ni une page d'invitation à agir (journée IA, contact…), qui
 * relève de l'appel à l'action unique et ne compte pas dans le maillage. Sans doublon, chemins `/fr/…`.
 */
export function completerLiensInternes(
  liens: ReadonlyArray<string>,
  candidats: ReadonlyArray<string>,
  hotes: ReadonlyArray<string> = HOTES_DEFAUT,
  min: number = LIENS_INTERNES_MIN,
): string[] {
  const sortie = [...liens];
  const vus = new Set(sortie.map((l) => normaliserLienInterne(l, hotes) ?? l));
  const utilisables = (): number =>
    sortie.filter((l) => !hrefInterdit(l) && !estLienAppelAction(l)).length;
  for (const brut of candidats) {
    if (utilisables() >= min) break;
    const chemin = normaliserLienInterne(brut, hotes);
    if (chemin === null || vus.has(chemin) || hrefInterdit(chemin) || estLienAppelAction(chemin)) {
      continue;
    }
    vus.add(chemin);
    sortie.push(chemin);
  }
  return sortie;
}
