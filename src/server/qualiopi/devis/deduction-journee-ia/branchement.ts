/**
 * Petits assistants des écrivains de devis pour la déduction de la Journée IA (PR D4) : jour de
 * Paris du geste, interrupteur pour un client. Aucune règle ici : voir `regle.ts` et `application.ts`.
 */
import { prisma } from "@/lib/prisma";
import { parisDateISO } from "@/server/qualiopi/presence/time";
import { estActifPour, lireInterrupteurQualiopi } from "../../socle/interrupteurs";
import { LOT_DEVIS_DEDUCTION_JOURNEE_IA } from "./interrupteur";
import { DeductionRefusee, ligneEstDeduction, verifierDeductionALaSignature } from "./application";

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

/**
 * Contrôle EN LECTURE, avant la signature du client : le devis classique porte-t-il une déduction
 * qui ne tiendrait plus ? Rend le message de refus, ou `null` (rien à refuser). Un devis sans ligne
 * de déduction ne fait aucun accès à la base.
 */
export async function refusDeductionAvantSignature(
  devis: ReadonlyArray<{
    id?: string;
    clientId?: string;
    lignes?: unknown;
    offre?: unknown;
  }>,
): Promise<string | null> {
  for (const d of devis) {
    if (d.offre != null || !Array.isArray(d.lignes) || !d.lignes.some(ligneEstDeduction)) continue;
    if (!d.id || !d.clientId) continue;
    try {
      await verifierDeductionALaSignature(prisma, {
        devisId: d.id,
        clientId: d.clientId,
        lignes: d.lignes as never,
        offre: null,
        aujourdhuiParis: jourDeParis(),
      });
    } catch (err) {
      if (err instanceof DeductionRefusee) return err.message;
      throw err;
    }
  }
  return null;
}
