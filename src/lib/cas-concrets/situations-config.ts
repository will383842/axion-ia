/**
 * Pages de SITUATION (`/fr/cas-concrets/situations/<slug>`) : le réglage d'ouverture. ÉTEINT par défaut.
 *
 * Une situation est publique si `SITUATIONS_ALLUMEES` vaut `true`, SI la clé « cas-concrets » est allumée, si son
 * texte est publiable, et si assez de ses cas sont publiés (règle dans `situations.ts`, `estComplete`).
 */

/** `false` = aucune page de situation : tout répond 404, rien au plan. */
export const SITUATIONS_ALLUMEES: boolean = false;

/** Date d'écriture de ce réglage : une date d'attente, jamais une date d'ouverture. */
export const SITUATIONS_DATE_ATTENTE = "2026-12-22";

/** Date d'ouverture de la famille de pages (AAAA-MM-JJ). À poser le jour de l'allumage. */
export const SITUATIONS_DATE_OUVERTURE: string = SITUATIONS_DATE_ATTENTE;

/** Allumer sans poser la vraie date d'ouverture est une erreur (un test la refuse). */
export const dateOuverturePosee = (allumees: boolean, date: string): boolean =>
  !allumees || date !== SITUATIONS_DATE_ATTENTE;

/** Nombre de cas publiés qu'il faut au plus pour ouvrir une situation (elle en a parfois moins). */
export const SITUATIONS_CAS_REQUIS = 6;

/**
 * Tournures du garde `mots-interdits.ts` admises par le pilote pour UNE situation. VIDE : aucune ne l'est.
 * Le garde vise l'offre d'Axion-IA.com ; certaines situations parlent des abonnements ou des gestes offerts DU LECTEUR.
 * Sans ligne ici, une situation dont le texte contient une de ces tournures reste fermée.
 * `tournures` = les noms de `TOURNURES_INTERDITES` (ex. « abonnement »).
 */
export const SITUATIONS_TOURNURES_ADMISES: ReadonlyArray<{
  slug: string;
  tournures: ReadonlyArray<string>;
  date: string;
  raison: string;
}> = [];

/** D'où viennent les fichiers copiés dans `src/content/cas-concrets/situations/`. */
export const SOURCE_SITUATIONS = {
  depot: "will383842/axion-plans-prive",
  branche: "main",
  commit: "84ae713",
  fichier: "geo/cas-concrets-geo/export/situations-publiables.json",
  copieLe: "2026-12-22",
} as const;
