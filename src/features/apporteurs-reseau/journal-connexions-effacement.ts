/**
 * Effacement automatique de l'historique de connexion des apporteurs, à 12 mois (plan 2026-12-04,
 * lot 12).
 *
 * 🛑 Décision : SEULES les lignes de `apporteur_connexions` de plus de 12 mois sont effacées.
 * AUCUNE autre donnée : ni dossier, ni contact, ni pièce, ni aucune autre table. Une ligne de
 * moins de 12 mois n'est jamais touchée. Verrouillé par `journal-connexions-effacement.spec.ts`.
 *
 * La durée est écrite en dur (aucune variable d'environnement) : elle est annoncée à la
 * personne par la notice, et une variable permettrait de la faire mentir.
 *
 * Pas de `server-only` : appelé par le worker, qui tourne sous `tsx`.
 */

import { prisma } from "@/lib/prisma";

/** Durée de conservation de l'historique de connexion, en mois. */
export const CONNEXIONS_MOIS = 12;

/** Les lignes dont `debutAt` est antérieur à cette date sont échues. */
export function limiteEffacementConnexions(maintenant: Date = new Date()): Date {
  const limite = new Date(maintenant.getTime());
  limite.setUTCMonth(limite.getUTCMonth() - CONNEXIONS_MOIS);
  return limite;
}

/**
 * Efface les connexions échues et rend leur nombre. Table absente (P2021 : worker plus récent que
 * la migration, fenêtre app/worker) : rien à faire. Toute autre erreur remonte.
 */
export async function effacerConnexionsEchues(maintenant: Date = new Date()): Promise<number> {
  try {
    const res = await prisma.apporteurConnexion.deleteMany({
      where: { debutAt: { lt: limiteEffacementConnexions(maintenant) } },
    });
    return res.count;
  } catch (err) {
    if ((err as { code?: string } | null)?.code === "P2021") return 0;
    throw err;
  }
}
