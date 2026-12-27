/**
 * « Défaire » : quels éléments une fusion a-t-elle vraiment apportés ? PUR, lu dans le seul JOURNAL des
 * fusions, jamais dans la position actuelle des fiches (elle ne dit plus qui vient d'où dès que des
 * fusions se croisent avec des « Défaire »).
 *
 * Un élément listé par la fusion f en est SORTI quand une fusion g plus ancienne, qui le liste aussi et
 * dont il n'est pas lui-même sorti, a été défaite après f : ce « Défaire » l'a rendu à une fiche d'avant,
 * en le retirant aussi de f. Le calcul remonte de g en g ; il s'arrête, chacune étant plus ancienne.
 *
 * Un PLACEMENT (quelqu'un déplace ou range un rendez-vous, le calcul repropose une fiche) repart de
 * zéro : l'élément n'est plus là par une fusion d'avant, et seules celles d'après peuvent le rendre.
 */

export interface FusionDuJournal {
  readonly id: string;
  readonly le: Date;
  readonly defaiteLe: Date | null;
  /** Les éléments qu'elle liste. */
  readonly elements: ReadonlySet<string>;
}

function estSorti(
  element: string,
  f: FusionDuJournal,
  anciennes: readonly FusionDuJournal[],
  place: Date | undefined,
): boolean {
  return anciennes.some(
    (g) =>
      g.le < f.le &&
      (place === undefined || g.le > place) &&
      g.defaiteLe !== null &&
      g.defaiteLe > f.le &&
      g.elements.has(element) &&
      !estSorti(element, g, anciennes, place),
  );
}

/**
 * Les éléments que `f` liste et qui n'en sont pas sortis. `anciennes` : les fusions d'avant f qui ont
 * alimenté la fiche absorbée, défaites ou non. `places` : le dernier placement de chaque élément.
 */
export function elementsEncorePortes(
  f: FusionDuJournal,
  anciennes: readonly FusionDuJournal[],
  places: ReadonlyMap<string, Date> = new Map(),
): string[] {
  return [...f.elements].filter((x) => {
    const place = places.get(x);
    if (place !== undefined && place >= f.le) return false;
    return !estSorti(x, f, anciennes, place);
  });
}

export interface EvenementDeRattachement {
  readonly rencontreId: string;
  readonly action: string;
  readonly ancienClientId: string | null;
  readonly nouveauClientId: string | null;
  readonly survenuLe: Date;
}

/**
 * Le dernier placement de chaque RENDEZ-VOUS rangé : « Déplacer ». `fusionne` et `annule` sont écrits
 * par « Fusionner » et « Défaire » : pas un placement. « Ranger » (`valide`) ne compte pas : il prend un
 * rendez-vous qui n'était sur aucune fiche, donc qu'aucune fusion d'avant ne liste.
 */
export function placementsDesRendezVous(
  evenements: readonly EvenementDeRattachement[],
): Map<string, Date> {
  return derniers(evenements.filter((e) => e.action === "deplace"));
}

/**
 * Le dernier placement de chaque PROPOSITION : une proposition du calcul, sans fiche d'avant (celles de
 * « Fusionner » et de « Défaire » en ont toujours une). Reproposer la même fiche, pour un autre motif,
 * ne place rien.
 */
export function placementsDesPropositions(
  evenements: readonly EvenementDeRattachement[],
): Map<string, Date> {
  const ou = new Map<string, string | null>();
  const places: EvenementDeRattachement[] = [];
  const proposes = evenements.filter((e) => e.action === "propose");
  for (const e of [...proposes].sort((a, b) => a.survenuLe.getTime() - b.survenuLe.getTime())) {
    if (e.ancienClientId === null && ou.get(e.rencontreId) !== e.nouveauClientId) places.push(e);
    ou.set(e.rencontreId, e.nouveauClientId);
  }
  return derniers(places);
}

function derniers(evenements: readonly EvenementDeRattachement[]): Map<string, Date> {
  const places = new Map<string, Date>();
  for (const e of evenements) {
    const deja = places.get(e.rencontreId);
    if (deja === undefined || e.survenuLe > deja) places.set(e.rencontreId, e.survenuLe);
  }
  return places;
}
