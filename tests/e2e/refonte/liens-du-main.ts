/**
 * Délai ajouté à un test e2e qui contrôle les liens internes d'une page v2027, sans dépendance à Playwright (testé par
 * Vitest : `tests/unit/refonte/geo-lot-3/liens-du-main.spec.ts`). Les requêtes elles-mêmes (HEAD puis GET, file
 * continue) sont dans `verifierLiensDuMain` (`outils.ts`), prouvées par `outils.spec.ts`.
 *
 * Pourquoi (22/12/2026) : sur un runner chargé, `/fr/faq` (une centaine de liens) dépassait les 30 s du test. Le délai
 * grandit avec le nombre de liens, au lieu d'un plafond fixe ; aucun lien n'est écarté.
 */

/** Nombre de liens couverts par une tranche de délai. */
export const LIENS_PAR_TRANCHE = 12;
/** Temps ajouté au délai du test par tranche de liens. */
export const BUDGET_PAR_TRANCHE_MS = 20_000;

/** Temps à ajouter au délai du test pour vérifier `nombre` liens. */
export function budgetLiensMs(nombre: number): number {
  return Math.ceil(nombre / LIENS_PAR_TRANCHE) * BUDGET_PAR_TRANCHE_MS;
}
