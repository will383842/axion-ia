/**
 * Cas proches d'un cas (maillage interne) : d'abord ses voisins du catalogue, puis des cas du même gain et de la
 * même famille de secteurs. Seuls des cas PUBLIÉS sont proposés. La liste rendue ne pose jamais deux cas voisins
 * côte à côte (intercalaire `null` si aucun rangement n'existe). Module pur.
 */
import { secteursDuCas } from "./facettes";
import { ordonnerSansVoisins, sontVoisins } from "./liste";
import type { CasConcret } from "./types";

export const NOMBRE_DE_PROCHES = 3;

export function prochesDuCas(
  cas: CasConcret,
  publies: ReadonlyArray<CasConcret>,
  max: number = NOMBRE_DE_PROCHES,
): Array<CasConcret | null> {
  const autres = publies.filter((c) => c.id !== cas.id);
  const secteurs = new Set(secteursDuCas(cas));
  const partage = (c: CasConcret) => secteursDuCas(c).some((s) => secteurs.has(s));
  const rangs: ReadonlyArray<(c: CasConcret) => boolean> = [
    (c) => sontVoisins(cas, c),
    (c) => c.gain_principal === cas.gain_principal && partage(c),
    (c) => c.gain_principal === cas.gain_principal,
    (c) => partage(c),
    () => true,
  ];
  const candidats: CasConcret[] = [];
  for (const garde of rangs)
    for (const c of autres) if (garde(c) && !candidats.includes(c)) candidats.push(c);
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
  return ordonnerSansVoisins(choisis);
}
