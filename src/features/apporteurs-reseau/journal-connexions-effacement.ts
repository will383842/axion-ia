/**
 * Allègement automatique de l'historique de connexion des apporteurs, à 12 mois (plan 2026-12-04,
 * lot 12).
 *
 * 🛑 Décision du propriétaire : au-delà de 12 mois, les champs SENSIBLES des lignes de
 * `apporteur_connexions` sont VIDÉS (updateMany) ; AUCUNE ligne n'est supprimée. Aucune autre
 * table n'est touchée. Une ligne de moins de 12 mois n'est jamais touchée. Verrouillé par `journal-connexions-effacement.spec.ts`.
 *
 * La durée est écrite en dur (aucune variable d'environnement) : elle est annoncée à la
 * personne par la notice, et une variable permettrait de la faire mentir.
 *
 * Pas de `server-only` : appelé par le worker, qui tourne sous `tsx`.
 */

import { prisma } from "@/lib/prisma";

/** Durée de conservation des champs sensibles de l'historique de connexion, en mois. */
export const CONNEXIONS_MOIS = 12;

/** Champs vidés (mêmes que l'effacement RGPD à la demande). Date, événement et nombre restent. */
export const CHAMPS_VIDES_CONNEXION = {
  ipHash: null,
  appareil: null,
  systeme: null,
  navigateur: null,
  pays: null,
  ville: null,
} as const;

/** Les lignes dont `debutAt` est antérieur à cette date sont échues. */
export function limiteEffacementConnexions(maintenant: Date = new Date()): Date {
  const limite = new Date(maintenant.getTime());
  limite.setUTCMonth(limite.getUTCMonth() - CONNEXIONS_MOIS);
  return limite;
}

/**
 * Vide les champs sensibles des connexions échues et rend le nombre de lignes allégées. Les
 * lignes déjà allégées (`allegeeAt` renseigné) ne sont pas retouchées. Table absente (P2021 :
 * fenêtre app/worker) : rien à faire. Toute autre erreur remonte.
 */
export async function effacerConnexionsEchues(maintenant: Date = new Date()): Promise<number> {
  try {
    const res = await prisma.apporteurConnexion.updateMany({
      where: { debutAt: { lt: limiteEffacementConnexions(maintenant) }, allegeeAt: null },
      data: { ...CHAMPS_VIDES_CONNEXION, allegeeAt: maintenant },
    });
    return res.count;
  } catch (err) {
    if ((err as { code?: string } | null)?.code === "P2021") return 0;
    throw err;
  }
}
