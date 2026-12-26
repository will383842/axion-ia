/**
 * Dépense maximale d'UN contenu, vérification finale comprise. Source unique des calculs de budget
 * (rythme de la chaîne, écran du plan, écran « Nouvelle campagne »).
 *
 * Éteint (défaut) : la réservation par contenu, 3 $. `CONTENU_PLAFOND_VERIFICATION_V1` allumé : la
 * vérification finale est jugée sur l'engagé AVANT elle, son propre plafond par appel s'ajoute donc.
 * Le plafond posé sur le job (`inputPayload.plafondJobUsd`), lui, ne change pas.
 */

import {
  PLAFOND_APPEL_VERIFICATION_FAITS_USD,
  plafondVerificationActif,
} from "../providers/blog-claude-plafonds";
import { PLAFOND_COUT_CONTENU_USD } from "./roles/commun";

export function coutMaxParContenuUsd(
  env: Readonly<Record<string, string | undefined>> = process.env,
): number {
  return (
    PLAFOND_COUT_CONTENU_USD +
    (plafondVerificationActif(env) ? PLAFOND_APPEL_VERIFICATION_FAITS_USD : 0)
  );
}
