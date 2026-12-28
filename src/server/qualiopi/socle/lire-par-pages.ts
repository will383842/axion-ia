/**
 * Lire TOUTES les lignes d'une requête, par pages bornées.
 *
 * Une règle d'alerte qui lit « les N premières » lignes PUIS écarte des cas en
 * mémoire (session d'essai, convention déjà réglée, facture vivante…) peut remplir
 * ses N places de lignes écartées : la ligne qui devait alerter n'est jamais lue,
 * et la fermeture automatique prend ce silence pour une cause disparue. Ici, chaque
 * requête reste bornée, mais la lecture va jusqu'au bout.
 *
 * Le curseur est un filtre `id > dernier lu`, pas un `cursor` Prisma : celui-ci rend
 * une page VIDE si la ligne du curseur est supprimée entre deux pages, donc une
 * lecture tronquée sans le dire. L'ordre est celui des identifiants : trier après
 * lecture (`trierParDate`) si l'ordre compte.
 *
 * Module neutre (aucun client Prisma).
 */

export const TAILLE_PAGE = 500;

export interface Page {
  /** À étaler DANS le `where` (qui ne doit pas porter d'autre filtre `id`). */
  readonly apres: { readonly id?: { readonly gt: string } };
  /** À étaler À CÔTÉ du `where`. */
  readonly bornes: { readonly orderBy: { readonly id: "asc" }; readonly take: number };
}

export async function lireParPages<T extends { readonly id: string }>(
  lire: (page: Page) => Promise<T[]>,
): Promise<T[]> {
  const bornes = { orderBy: { id: "asc" }, take: TAILLE_PAGE } as const;
  const toutes: T[] = [];
  let dernier: string | undefined;
  for (;;) {
    const lot = await lire({ apres: dernier === undefined ? {} : { id: { gt: dernier } }, bornes });
    toutes.push(...lot);
    if (lot.length < TAILLE_PAGE) return toutes;
    const suivant = lot[lot.length - 1]!.id;
    // Un `where` qui oublie `apres` relirait la même page sans fin. Lever met la
    // règle en échec, ce qui se voit et suspend les fermetures ; s'arrêter tairait.
    if (suivant === dernier) throw new Error("lireParPages : la lecture n'avance pas");
    dernier = suivant;
  }
}

/** Copie triée par date ; les lignes sans date en dernier. */
export function trierParDate<T>(
  lignes: readonly T[],
  date: (ligne: T) => Date | null | undefined,
  sens: "croissant" | "decroissant" = "croissant",
): T[] {
  const signe = sens === "croissant" ? 1 : -1;
  return [...lignes].sort((a, b) => {
    const da = date(a);
    const db = date(b);
    if (da == null || db == null) return Number(da == null) - Number(db == null);
    return signe * (da.getTime() - db.getTime());
  });
}
