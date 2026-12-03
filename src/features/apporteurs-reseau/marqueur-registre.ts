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

/**
 * Date (ISO) à laquelle l'e-mail groupé « pièces + Kbis » de la console est parti : il vaut demande
 * de Kbis, la routine automatique ne redemande donc rien (chantier e-mails Kbis, PR 6).
 */
export const CLE_KBIS_DEMANDE_AT = "_kbis_demande_at";

export type RaisonRegistre = "indisponible" | "introuvable";

/**
 * Le registre est-il INDISPONIBLE (panne, 429) pour ce dossier ? Marqueur posé ET raison différente
 * de « introuvable ». Un ancien marqueur sans raison compte comme indisponible. Source unique de la
 * règle de fer : le Kbis n'est demandé que registre indisponible, jamais entreprise introuvable.
 */
export function registreIndisponibleMarque(
  declarations: Readonly<Record<string, unknown>> | null | undefined,
): boolean {
  return (
    Boolean(declarations?.[CLE_REGISTRE_INDISPONIBLE]) &&
    declarations?.[CLE_REGISTRE_RAISON] !== "introuvable"
  );
}

/** Le Kbis est-il exigé ? Oui quand le registre est marqué indisponible (jamais « introuvable »). */
export function kbisExige(declarations: Readonly<Record<string, unknown>> | null | undefined) {
  return registreIndisponibleMarque(declarations);
}
