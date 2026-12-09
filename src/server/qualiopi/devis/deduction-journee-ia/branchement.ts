/**
 * Petits assistants des écrivains de devis pour la déduction de la Journée IA (PR D4) : jour de
 * Paris du geste, interrupteur pour un client. Aucune règle ici : voir `regle.ts` et `application.ts`.
 */
import { prisma } from "@/lib/prisma";
import { parisDateISO } from "@/server/qualiopi/presence/time";
import { estActifPour, lireInterrupteurQualiopi } from "../../socle/interrupteurs";
import { LOT_DEVIS_DEDUCTION_JOURNEE_IA } from "./interrupteur";

/** Jour de Paris (`AAAA-MM-JJ`) d'un instant. */
export const jourDeParis = (d: Date = new Date()): string => parisDateISO(d);

/**
 * La déduction agit-elle pour ce client ? État « essai » : seulement pour une fiche d'essai
 * (`ClientTestInterne`), comme les formules. Ne lève jamais : une erreur de lecture vaut faux.
 */
export async function deductionActivePourClient(
  clientId: string,
  client?: Parameters<typeof lireInterrupteurQualiopi>[1],
): Promise<boolean> {
  const etat = await lireInterrupteurQualiopi(LOT_DEVIS_DEDUCTION_JOURNEE_IA, client);
  if (etat === "eteint") return false;
  if (etat === "actif") return true;
  try {
    const l = await prisma.clientTestInterne.findUnique({
      where: { clientId },
      select: { clientId: true },
    });
    return estActifPour(etat, { estTestInterne: l !== null && l !== undefined });
  } catch {
    return false;
  }
}
