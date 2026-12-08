/**
 * C7d — conservation BORNÉE de la trace d'arrivée (page et canal d'arrivée, jour, campagne).
 *
 * 🛑 Ne touche QUE la trace : la page et le canal de la ligne `rendez_vous_arrivees` sont VIDÉS (la ligne reste, aucune suppression : cliquet RGPD 39-5), et la clé
 * `details.funnel.arrivee` d'une demande de contact est RETIRÉE du JSON. Aucun contact, aucune
 * demande, aucun rendez-vous n'est supprimé ni modifié par ailleurs. La durée est écrite en
 * dur : elle est annoncée à la personne par la notice (bannière, politique de confidentialité,
 * page cookies), via `ARRIVEE_CONSERVATION_MOIS`, source unique des textes.
 *
 * Pas de `server-only` : appelé par le worker, qui tourne sous `tsx`.
 */
import { prisma } from "@/lib/prisma";
import { ARRIVEE_CONSERVATION_MOIS } from "@/lib/arrivee";

export { ARRIVEE_CONSERVATION_MOIS };

/** Les traces créées avant cette date sont échues. */
export function limiteArrivee(maintenant: Date = new Date()): Date {
  const limite = new Date(maintenant.getTime());
  limite.setUTCMonth(limite.getUTCMonth() - ARRIVEE_CONSERVATION_MOIS);
  return limite;
}

export interface BilanArrivee {
  readonly rendezVous: number;
  readonly demandes: number;
}

/**
 * Vide les traces d'arrivée échues. Table absente (P2021 : fenêtre app/worker) : rien à faire.
 * Toute autre erreur remonte.
 */
export async function effacerArriveesEchues(maintenant: Date = new Date()): Promise<BilanArrivee> {
  const limite = limiteArrivee(maintenant);
  let rendezVous = 0;
  let demandes = 0;
  try {
    const res = await prisma.rendezVousArrivee.updateMany({
      where: {
        createdAt: { lt: limite },
        OR: [{ pageArrivee: { not: null } }, { canalArrivee: { not: null } }],
      },
      data: { pageArrivee: null, canalArrivee: null },
    });
    rendezVous = res.count;
  } catch (err) {
    if ((err as { code?: string } | null)?.code !== "P2021") throw err;
  }
  // Retire la seule clé `funnel.arrivee` ; la demande, ses coordonnées et la campagne (`funnel.utm`) restent.
  demandes = Number(
    await prisma.$executeRaw`UPDATE "submissions" SET "details" = "details" #- '{funnel,arrivee}' WHERE "created_at" < ${limite} AND "details" #> '{funnel,arrivee}' IS NOT NULL`,
  );
  return { rendezVous, demandes };
}
