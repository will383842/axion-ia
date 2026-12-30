// Contrat terminé et TOUT VERSÉ : dans le nouvel espace, une page reste, avec les factures (décision du 29/12).
// Espace actuel (nouvel espace éteint) : rien ne change, aucune lecture. Sans facture, rien à montrer : la page
// neutre. Une fiche retirée du réseau est écartée par l'appelant, avant.
import { prisma } from "@/lib/prisma";

import { espaceV10Pour } from "./design-v10/interrupteur-espace-v10";
import { mesCommissionsActive } from "./interrupteur-mes-commissions";

export async function facturesAGarder(apporteurId: string): Promise<boolean> {
  // Le PDF d'une facture est servi sous l'interrupteur de « Mes commissions » : éteint, pas de page.
  if (!espaceV10Pour(apporteurId) || !mesCommissionsActive()) return false;
  const n = await prisma.commissionApporteur.count({
    where: { apporteurId, autofactureNumero: { not: null } },
  });
  return n > 0;
}
