/**
 * « Baisse expliquée » (lot G12) : une baisse de clics Google qui COÏNCIDE avec une mise à jour de
 * Google, une mise en ligne du site ou une demande de ré-indexation. Module PUR (aucun accès base).
 *
 * Coïncidence n'est pas cause : le texte affiché dit « coïncide avec », jamais « causée par ».
 * Une baisse sans événement voisin est rendue aussi (`causes: []`) : on ne cache pas une baisse
 * parce qu'on ne sait pas l'expliquer.
 */

export type GenreEvenement = "google" | "site" | "indexation";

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
