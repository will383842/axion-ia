/**
 * Cas proches d'un cas (maillage interne) : d'abord ses voisins du catalogue, puis des cas du même gain et de la
 * même famille de secteurs. Seuls des cas PUBLIÉS sont proposés. La liste rendue ne pose jamais deux cas voisins
 * côte à côte (intercalaire `null` si aucun rangement n'existe). Module pur.
 *
 * Les choix se font pour TOUTE la liste publiée à la fois : à proximité égale, on prend le cas le moins cité, puis on
 * répare les cas que personne ne cite. Sans cela, les premiers du catalogue étaient cités partout et un quart des
 * pages ne recevait aucun lien d'une autre page de cas.
 */
import { secteursDuCas } from "./facettes";
import { ordonnerSansVoisins, sontVoisins } from "./liste";
import type { CasConcret } from "./types";

export const NOMBRE_DE_PROCHES = 3;

/** Dernier rang qui garde un vrai point commun (gain ou famille de secteurs). Au-delà : aucun rapport. */
const DERNIER_RANG_COMMUN = 3;

type Rang = (de: CasConcret, vers: CasConcret) => number;

/** Proximité de deux cas : 0 voisins, 1 même gain et secteur commun, 2 même gain, 3 secteur commun, 4 rien. */
function rangs(cas: ReadonlyArray<CasConcret>): Rang {
  const secteurs = new Map(cas.map((c) => [c.id, new Set(secteursDuCas(c))]));
  return (de, vers) => {
    if (sontVoisins(de, vers)) return 0;
    const siens = secteurs.get(de.id);
    const partage = [...(secteurs.get(vers.id) ?? [])].some((s) => siens?.has(s));
    if (de.gain_principal === vers.gain_principal) return partage ? 1 : 2;
    return partage ? 3 : 4;
  };
}

/** Les cas choisis pour chaque cas de la liste (clé : identifiant), avant rangement. */
function choisirPourTous(
  publies: ReadonlyArray<CasConcret>,
  max: number,
): ReadonlyMap<string, CasConcret[]> {
  const rang = rangs(publies);
  const cites = new Map(publies.map((c) => [c.id, 0]));
  const fois = (c: CasConcret) => cites.get(c.id) ?? 0;
  const compter = (c: CasConcret, n: number) => cites.set(c.id, fois(c) + n);
  const choix = new Map<string, CasConcret[]>();

  publies.forEach((cas, i) => {
    const candidats = publies
      .flatMap((c, j) =>
        // `ecart` : distance dans la liste, en partant du cas. À égalité, chacun commence par ses suivants.
        j === i
          ? []
          : [{ c, r: rang(cas, c), n: fois(c), ecart: (j - i + publies.length) % publies.length }],
      )
      .sort((a, b) => a.r - b.r || a.n - b.n || a.ecart - b.ecart)
      .map((x) => x.c);
    // On préfère des cas qui ne sont pas voisins entre eux ; on ne complète avec des voisins que s'il en manque.
    const choisis: CasConcret[] = [];
    for (const c of candidats) {
      if (choisis.length >= max) break;
      if (!choisis.some((x) => sontVoisins(x, c))) choisis.push(c);
    }
    for (const c of candidats) {
      if (choisis.length >= max) break;
      if (!choisis.includes(c)) choisis.push(c);
    }
    choisis.forEach((c) => compter(c, 1));
    choix.set(cas.id, choisis);
  });

  // Un cas que personne ne cite prend, chez le cas le plus proche de lui, la place d'un cas cité ailleurs.
  for (const oublie of publies) {
    if (fois(oublie) > 0) continue;
    let mieux: { cout: number; hote: CasConcret; sort: CasConcret } | null = null;
    for (const hote of publies) {
      if (hote.id === oublie.id) continue;
      const r = rang(hote, oublie);
      if (r > DERNIER_RANG_COMMUN) continue;
      const siens = choix.get(hote.id) ?? [];
      for (const sort of siens) {
        if (fois(sort) < 2) continue;
        if (siens.some((x) => x !== sort && sontVoisins(x, oublie))) continue;
        // D'abord la perte de proximité pour l'hôte, puis la proximité de l'oublié, puis le cas le plus cité.
        const cout = (r - rang(hote, sort)) * 1e6 + r * 1e4 - fois(sort);
        if (!mieux || cout < mieux.cout) mieux = { cout, hote, sort };
      }
    }
    if (!mieux) continue;
    const { hote, sort } = mieux;
    choix.set(
      hote.id,
      (choix.get(hote.id) ?? []).map((x) => (x === sort ? oublie : x)),
    );
    compter(sort, -1);
    compter(oublie, 1);
  }
  return choix;
}

/** La liste publiée est la même (même tableau) tant qu'aucune vague ne s'ouvre : un seul calcul par liste. */
const memo = new WeakMap<
  ReadonlyArray<CasConcret>,
  { max: number; choix: ReadonlyMap<string, CasConcret[]> }
>();

export function prochesDuCas(
  cas: CasConcret,
  publies: ReadonlyArray<CasConcret>,
  max: number = NOMBRE_DE_PROCHES,
): Array<CasConcret | null> {
  // Un cas absent de la liste (aperçu) est ajouté au calcul, sans jamais être proposé à la place d'un cas public.
  if (!publies.some((c) => c.id === cas.id)) {
    return ordonnerSansVoisins(choisirPourTous([cas, ...publies], max).get(cas.id) ?? []);
  }
  let connu = memo.get(publies);
  if (connu?.max !== max) {
    connu = { max, choix: choisirPourTous(publies, max) };
    memo.set(publies, connu);
  }
  return ordonnerSansVoisins(connu?.choix.get(cas.id) ?? []);
}
