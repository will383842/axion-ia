/**
 * Marqueur « registre muet » du JSON `declarations` — module LÉGER, atteint par le WORKER.
 *
 * ⚠️ Aucun import ici : `signature-regles` tire `contrat-pdf` (`server-only`), que le worker ne
 * peut pas charger (verrou `aucun-module-du-worker-nimporte-server-only.spec.ts`). `signature-regles`
 * ré-exporte ces symboles : les appelants existants ne changent pas.
 */

/** Marqueur, dans le JSON `declarations`, d'une admission non jugée (registre muet). */
export const CLE_REGISTRE_INDISPONIBLE = "_registre_indisponible";

/**
 * Raison du registre muet, posée à côté du marqueur : « indisponible » (panne, 429) ou
 * « introuvable » (le registre répond mais ne connaît pas ce numéro). Ne sert qu'au libellé.
 */
export const CLE_REGISTRE_RAISON = "_registre_raison";

export type RaisonRegistre = "indisponible" | "introuvable";

/** Le Kbis est-il exigé ? Oui tant que le marqueur « registre muet » est posé. */
export function kbisExige(declarations: Readonly<Record<string, unknown>> | null | undefined) {
  return Boolean(declarations?.[CLE_REGISTRE_INDISPONIBLE]);
}
