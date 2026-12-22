/**
 * Contrôle des liens internes d'une page v2027, sans dépendance à Playwright (testé par Vitest :
 * `tests/unit/refonte/geo-lot-3/liens-du-main.spec.ts`). `outils.ts` le branche sur `page.request`.
 *
 * Pourquoi (22/12/2026) : sur un runner chargé, `/fr/faq` (environ 90 liens) dépassait les 30 s du test, par lots
 * de 6 requêtes GET. Trois réglages, aucun contrôle retiré :
 *   1. HEAD d'abord : le serveur calcule le statut sans envoyer le corps de la page ;
 *   2. lots de 12 au lieu de 6 ;
 *   3. le délai du test grandit avec le nombre de lots (`budgetLiensMs`), au lieu d'un plafond fixe.
 * Un lien n'est jamais accepté sur un doute : tout HEAD en erreur ou ≥ 400 est rejoué en GET, et c'est le GET qui
 * fait foi. Chaque lien de la liste est demandé ; aucun n'est échantillonné ici.
 */

export const LOT_LIENS = 12;
/** Délai d'une requête : large, parce qu'une page froide du serveur de test peut mettre plusieurs secondes. */
export const DELAI_REQUETE_MS = 45_000;
/** Temps ajouté au délai du test par lot de liens. */
export const BUDGET_PAR_LOT_MS = 20_000;

export interface Demandeur {
  /** Statut final (redirections suivies). Peut lever : réseau, délai dépassé, méthode refusée. */
  head(href: string): Promise<number>;
  get(href: string): Promise<number>;
}

export interface StatutLien {
  href: string;
  statut: number;
  /** Méthode qui a donné le statut retenu. */
  methode: "HEAD" | "GET";
}

/** Temps à ajouter au délai du test pour vérifier `nombre` liens. */
export function budgetLiensMs(nombre: number): number {
  return Math.ceil(nombre / LOT_LIENS) * BUDGET_PAR_LOT_MS;
}

async function statutDUnLien(href: string, demandeur: Demandeur): Promise<StatutLien> {
  try {
    const statut = await demandeur.head(href);
    if (statut < 400) return { href, statut, methode: "HEAD" };
  } catch {
    // HEAD en erreur (méthode refusée, délai) : le GET ci-dessous tranche.
  }
  return { href, statut: await demandeur.get(href), methode: "GET" };
}

/** Statut de CHAQUE lien, par lots de `LOT_LIENS` requêtes en parallèle, dans l'ordre de la liste. */
export async function statutsDesLiens(
  hrefs: ReadonlyArray<string>,
  demandeur: Demandeur,
): Promise<StatutLien[]> {
  const statuts: StatutLien[] = [];
  for (let i = 0; i < hrefs.length; i += LOT_LIENS) {
    const lot = hrefs.slice(i, i + LOT_LIENS);
    statuts.push(...(await Promise.all(lot.map((h) => statutDUnLien(h, demandeur)))));
  }
  return statuts;
}
