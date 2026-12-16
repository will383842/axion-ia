/**
 * « Baisse expliquée » (lot G12) : une baisse de clics Google qui COÏNCIDE avec une mise à jour de
 * Google, une mise en ligne du site ou une demande de ré-indexation. Module PUR (aucun accès base).
 *
 * Coïncidence n'est pas cause : le texte affiché dit « coïncide avec », jamais « causée par ».
 * Une baisse sans événement voisin est rendue aussi (`causes: []`) : on ne cache pas une baisse
 * parce qu'on ne sait pas l'expliquer.
 */

export type GenreEvenement = "google" | "site" | "indexation" | "incident";

export interface EvenementVisibilite {
  readonly genre: GenreEvenement;
  /** Premier jour (AAAA-MM-JJ). */
  readonly debut: string;
  /** Dernier jour (AAAA-MM-JJ, borne incluse) ; égal à `debut` pour un événement d'un jour. */
  readonly fin: string;
  readonly libelle: string;
}

/** Un jour de clics ; `clics` = `null` quand le jour n'a pas été reçu de Google (jamais un zéro). */
export interface JourClics {
  readonly jour: string;
  readonly clics: number | null;
}

export interface BaisseDetectee {
  /** Première et dernière journée de la semaine qui a baissé. */
  readonly debut: string;
  readonly fin: string;
  /** Clics de la semaine d'avant et de cette semaine. */
  readonly avant: number;
  readonly apres: number;
  /** Variation en % (négative). */
  readonly variationPct: number;
  readonly causes: ReadonlyArray<EvenementVisibilite>;
  /** Mises en ligne qui encadrent le début de la baisse (P-mesure-1) ; absent si le journal est vide. */
  readonly encadrement?: EncadrementMisesEnLigne;
}

/** Une mise en ligne du journal : SHA, jour (AAAA-MM-JJ) et numéros de PR. */
export interface MiseEnLigne {
  readonly sha: string;
  readonly jour: string;
  readonly prs: ReadonlyArray<number>;
}

export interface EncadrementMisesEnLigne {
  /** Dernière mise en ligne AVANT le début de la baisse (SHA court), ou `null`. */
  readonly precedent: string | null;
  /** Première mise en ligne À PARTIR du début de la baisse (SHA court), ou `null`. */
  readonly suivant: string | null;
  /** PR des deux mises en ligne qui bornent l'intervalle, sans doublon, triées. */
  readonly prs: ReadonlyArray<number>;
}

/** La Search Console publie ses chiffres avec environ deux jours de retard. */
export const RETARD_SEARCH_CONSOLE_JOURS = 2;

/** SHA court affiché. */
export const shaCourt = (sha: string): string => sha.slice(0, 7);

/**
 * Les deux mises en ligne qui encadrent le début d'une baisse, et les PR qu'elles portent.
 * Fonction PURE. Une mise en ligne du jour même du début compte comme « suivante » : le jour de
 * clics est entier, on ne sait pas si elle est partie avant ou après la baisse. Le retard de la
 * Search Console ne décale pas l'intervalle (le jour d'une donnée est celui du clic), il sert à
 * dire qu'une baisse récente est provisoire (voir `baissePossiblementProvisoire`).
 */
export function encadrerBaisse(
  misesEnLigne: ReadonlyArray<MiseEnLigne>,
  debut: string,
): EncadrementMisesEnLigne | undefined {
  if (misesEnLigne.length === 0) return undefined;
  const triees = [...misesEnLigne].sort((a, b) => a.jour.localeCompare(b.jour));
  const precedent = [...triees].reverse().find((m) => m.jour < debut) ?? null;
  const suivant = triees.find((m) => m.jour >= debut) ?? null;
  const prs = [...new Set([...(precedent?.prs ?? []), ...(suivant?.prs ?? [])])].sort(
    (a, b) => a - b,
  );
  return {
    precedent: precedent ? shaCourt(precedent.sha) : null,
    suivant: suivant ? shaCourt(suivant.sha) : null,
    prs,
  };
}

/** Vrai si la fin de la baisse est dans la fenêtre où la Search Console peut encore compléter ses chiffres. */
export function baissePossiblementProvisoire(fin: string, maintenant: Date): boolean {
  const limite = maintenant.getTime() - (RETARD_SEARCH_CONSOLE_JOURS + 1) * MS_JOUR;
  return t(fin) >= Date.parse(`${new Date(limite).toISOString().slice(0, 10)}T00:00:00Z`);
}

/** Fenêtre de comparaison : une semaine contre la semaine d'avant. */
export const JOURS_FENETRE_BAISSE = 7;
/** Sous ce nombre de clics la semaine d'avant, une variation n'a pas de sens (bruit). */
export const PLANCHER_CLICS_BAISSE = 20;
/** Baisse minimale retenue (−20 %). */
export const SEUIL_BAISSE = 0.2;
/** Un événement juste avant la semaine compte encore (effet décalé de quelques jours). */
export const MARGE_AVANT_JOURS = 3;

const MS_JOUR = 86_400_000;
const t = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);

function sommeFenetre(jours: ReadonlyArray<JourClics>, de: number): number | null {
  let s = 0;
  for (let i = de; i < de + JOURS_FENETRE_BAISSE; i++) {
    const c = jours[i]?.clics;
    if (c === null || c === undefined) return null; // un jour manquant : on ne compare pas
    s += c;
  }
  return s;
}

/** Vrai si l'événement touche la semaine [debut − marge, fin]. */
export function evenementCoincide(e: EvenementVisibilite, debut: string, fin: string): boolean {
  return t(e.debut) <= t(fin) && t(e.fin) >= t(debut) - MARGE_AVANT_JOURS * MS_JOUR;
}

/**
 * Les baisses d'une série de jours CONSÉCUTIFS (du plus ancien au plus récent), semaine contre
 * semaine d'avant, en partant de la fin. Une semaine dont un jour manque n'est jamais comparée.
 */
export function detecterBaisses(
  jours: ReadonlyArray<JourClics>,
  evenements: ReadonlyArray<EvenementVisibilite>,
): BaisseDetectee[] {
  const sortie: BaisseDetectee[] = [];
  for (let fin = jours.length; fin - 2 * JOURS_FENETRE_BAISSE >= 0; fin -= JOURS_FENETRE_BAISSE) {
    const debutApres = fin - JOURS_FENETRE_BAISSE;
    const apres = sommeFenetre(jours, debutApres);
    const avant = sommeFenetre(jours, debutApres - JOURS_FENETRE_BAISSE);
    if (apres === null || avant === null) continue;
    if (avant < PLANCHER_CLICS_BAISSE) continue;
    if (apres > avant * (1 - SEUIL_BAISSE)) continue;
    const j0 = jours[debutApres]!.jour;
    const j1 = jours[fin - 1]!.jour;
    sortie.push({
      debut: j0,
      fin: j1,
      avant,
      apres,
      variationPct: ((apres - avant) / avant) * 100,
      causes: evenements.filter((e) => evenementCoincide(e, j0, j1)),
    });
  }
  return sortie.reverse();
}

const jourFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** La phrase affichée (sans donnée personnelle : des dates, des nombres, des noms d'événements). */
export function phraseBaisse(b: BaisseDetectee): string {
  const pct = Math.round(Math.abs(b.variationPct));
  const tete = `Du ${jourFr(b.debut)} au ${jourFr(b.fin)}, les clics ont baissé de ${pct} % (${b.avant} → ${b.apres})`;
  if (b.causes.length === 0) {
    return `${tete} : aucune mise à jour, mise en ligne ni ré-indexation connue à cette date.`;
  }
  return `${tete} : cela coïncide avec ${b.causes.map((c) => c.libelle).join(" ; ")}.`;
}

/** Phrase d'encadrement : les mises en ligne voisines et leurs PR, avec le retard de la Search Console. */
export function phraseEncadrement(e: EncadrementMisesEnLigne): string {
  const sha = (s: string | null) => (s ? `« ${s} »` : "aucune");
  const prs = e.prs.length > 0 ? ` PR concernées : ${e.prs.map((n) => `#${n}`).join(", ")}.` : "";
  return `Mises en ligne voisines : avant ${sha(e.precedent)}, après ${sha(e.suivant)}.${prs} La Search Console publie avec environ ${RETARD_SEARCH_CONSOLE_JOURS} jours de retard : à lire comme une piste, pas une cause.`;
}
