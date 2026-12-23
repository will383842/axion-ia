/**
 * Console V10 — point d'entrée du tiroir « Pourquoi ce montant ? » (lot DS-24).
 * Composant SERVEUR asynchrone, posé sur chaque ligne de commission de la fiche apporteur.
 *
 * Interrupteur `APPORTEUR_CONSOLE_V10_ENABLED` éteint : rend `null` AVANT toute lecture ; la
 * fiche est alors identique au caractère près. Aucune garde nouvelle : la fiche est déjà
 * gardée (`gardePage("consultation")`) et montre déjà ces commissions ; ce composant n'est
 * importé nulle part ailleurs. Une lecture qui échoue ne casse pas la fiche : rien n'est rendu.
 */
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import {
  pourquoiMontantConsole,
  type PourquoiMontantConsole,
} from "@/features/apporteurs-reseau/pourquoi-montant";
import { lireCommissionFigee } from "@/features/apporteurs-reseau/pourquoi-montant-lecture";

import { TiroirPourquoiMontant } from "./TiroirPourquoiMontant";

export async function PourquoiMontantDeLaCommission({
  commissionId,
  apporteurId,
}: {
  commissionId: string;
  apporteurId: string;
}): Promise<React.ReactElement | null> {
  if (!consoleV10Active()) return null;
  let explication: PourquoiMontantConsole | null = null;
  try {
    const figee = await lireCommissionFigee(commissionId, apporteurId);
    explication = figee ? pourquoiMontantConsole(figee) : null;
  } catch {
    return null;
  }
  return explication ? <TiroirPourquoiMontant explication={explication} /> : null;
}
