/**
 * « Ma page web » (lot 6) : l'apporteur n'est pas laissé sans nouvelle. Si sa page n'est toujours pas en ligne
 * `DERNIER_REGARD_APRES_H` heures après la demande de préparation, l'écran dit « Votre page web demande un dernier
 * regard de l'équipe d'Axion-IA.com » (aucun e-mail automatique en plus). Lecture seule, aucun nom ni texte.
 */
import { prisma } from "@/lib/prisma";
import { DERNIER_REGARD_APRES_H } from "@/server/equipe/examen/bornes";

export const PHRASE_DERNIER_REGARD =
  "Votre page web demande un dernier regard de l'équipe d'Axion-IA.com.";

/** Pur : la demande de préparation date-t-elle d'assez longtemps ? */
export function dernierRegardAtteint(demandeLe: Date | null, maintenant: Date): boolean {
  if (!demandeLe) return false;
  return maintenant.getTime() - demandeLe.getTime() >= DERNIER_REGARD_APRES_H * 3_600_000;
}

/** La fiche (non publiée) attend-elle depuis plus de 48 h une préparation demandée aux agents ? */
export async function demandeUnDernierRegard(
  memberId: string,
  maintenant: Date = new Date(),
  db: Pick<typeof prisma, "teamPageAmelioration"> = prisma,
): Promise<boolean> {
  const l = await db.teamPageAmelioration.findFirst({
    where: { memberId, nature: "chef" },
    orderBy: { creeLe: "desc" },
    select: { creeLe: true },
  });
  return dernierRegardAtteint(l?.creeLe ?? null, maintenant);
}
