/**
 * « Je ne souhaite pas de page » : le refus d'une personne, réversible.
 *
 * Une ligne par apporteur (`team_page_refus`), refus actif tant que `annuleAt` est nul. Aucun motif, aucune
 * trace ailleurs. Volontairement SANS `server-only` : le worker (invitations, rappels) lit `refusActif`.
 * Table pas encore migrée (fenêtre app/worker) : aucun refus.
 */
import { estTableAbsente } from "@/lib/commercial-application/reponse-entrante";
import { prisma } from "@/lib/prisma";

export async function refusActif(apporteurId: string): Promise<{ depuis: Date } | null> {
  try {
    const l = await prisma.teamPageRefus.findUnique({
      where: { apporteurId },
      select: { refuseAt: true, annuleAt: true },
    });
    return l && l.annuleAt === null ? { depuis: l.refuseAt } : null;
  } catch (e) {
    if (estTableAbsente(e)) return null;
    throw e;
  }
}

/** Le refus devient actif (ou le redevient) à l'instant. */
export async function enregistrerRefus(apporteurId: string, source: "espace"): Promise<void> {
  const maintenant = new Date();
  // La version de la fiche avance avec le refus : une mise en ligne en cours au même instant le voit et s'arrête.
  await prisma.$transaction([
    prisma.teamPageRefus.upsert({
      where: { apporteurId },
      create: { apporteurId, refuseAt: maintenant, annuleAt: null, source },
      update: { refuseAt: maintenant, annuleAt: null, source },
    }),
    prisma.teamMember.updateMany({
      where: { apporteurReseauId: apporteurId },
      data: { updatedAt: maintenant },
    }),
  ]);
}

/** La personne change d'avis : le refus n'est plus actif. La ligne reste (preuve du « non »). */
export async function annulerRefus(apporteurId: string): Promise<void> {
  await prisma.teamPageRefus.updateMany({
    where: { apporteurId, annuleAt: null },
    data: { annuleAt: new Date() },
  });
}
