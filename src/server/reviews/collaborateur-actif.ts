/**
 * Un collaborateur peut-il encore être sollicité pour un avis ? (chantier « Avis », réserve 2 du
 * verdict de la PR #2996.) Mêmes refus que `envoyer()` de `features/apporteurs-reseau/envois.ts` :
 * retiré du réseau (`apporteur_reseau_retrait`, `remis_le` nul), plus la condition du balayage
 * (contrat `signe`, non résilié) et l'effacement RGPD. Une demande d'avis n'est pas un e-mail
 * lié à l'argent : aucune exception.
 *
 * Échec FERMÉ : une erreur de lecture lève, l'appelant ne met rien en file (réessai au passage suivant).
 * Table de retrait absente (P2021, migration pas jouée) : « personne n'est retiré », comme `retraitDe`.
 */

import { prisma } from "@/lib/prisma";

function tableAbsente(err: unknown): boolean {
  return !!err && typeof err === "object" && (err as { code?: unknown }).code === "P2021";
}

export async function collaborateurSollicitable(apporteurId: string): Promise<boolean> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { statut: true, resilieAt: true, effaceLe: true },
  });
  if (!a || a.statut !== "signe" || a.resilieAt || a.effaceLe) return false;
  try {
    const l = await prisma.apporteurReseauRetrait.findUnique({
      where: { apporteurId },
      select: { remisLe: true },
    });
    if (l && !l.remisLe) return false;
  } catch (err) {
    if (!tableAbsente(err)) throw err;
  }
  return true;
}
