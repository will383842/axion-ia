/**
 * Quel châssis pour ce nom d'envoi ? (lot E0)
 *
 * Deux sources, jamais d'autre :
 *   1. l'interrupteur de la famille (`EMAILS_2027`), tout « v2027 » depuis le 28/12/2026 ;
 *   2. l'aperçu de la console (`apercu`), posé par une page d'administration qui a vérifié le
 *      rôle (`lireApercu()`, décision D6 : UN seul interrupteur d'aperçu). Le worker ne le pose jamais.
 *
 * Un nom inconnu du classement (émis par une application plus récente que le worker) garde
 * l'ancien châssis : aucun rendu ne casse pour une famille qu'on ne connaît pas.
 *
 * Module PUR, sans `next`, `@/env` ni Prisma : il s'exécute dans le worker.
 */
import { famille2027 } from "./familles";
import { EMAILS_2027, type ChoixChassis, type FamilleEmail2027 } from "./interrupteur";

/** L'interrupteur lu comme une table large (sa valeur littérale « v2027 » ne se compare pas). */
const INTERRUPTEUR: Readonly<Record<FamilleEmail2027, ChoixChassis>> = EMAILS_2027;

export function chassisPour(nom: string, options: { apercu: boolean }): ChoixChassis {
  const famille = famille2027(nom);
  if (famille === null) return "ancienne";
  if (options.apercu) return "v2027";
  return INTERRUPTEUR[famille];
}
