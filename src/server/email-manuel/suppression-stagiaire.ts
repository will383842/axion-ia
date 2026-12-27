/**
 * Un stagiaire de la personne a-t-il demandé la suppression de ses données (`rgpd_demandes`) ?
 * Ouverte ou traitée : oui. Une demande d'accès (`export`) ou une suppression refusée : non. Un type
 * ou un état que ce code ne connaît pas : oui, dans le doute. Lecture seule ; une lecture impossible
 * LÈVE, l'appelant refuse. N'importe que la base : le worker l'importe.
 */

import { prisma } from "@/lib/prisma";

const STATUTS_CONNUS: ReadonlyArray<string> = ["demandee", "traitee", "refusee"];

function bloque({ type, statut }: { readonly type: string; readonly statut: string }): boolean {
  if (!STATUTS_CONNUS.includes(statut)) return true;
  if (type === "export") return false;
  return type !== "suppression" || statut !== "refusee";
}

export async function suppressionDemandee(stagiaires: ReadonlyArray<string>): Promise<boolean> {
  if (stagiaires.length === 0) return false;
  const demandes = await prisma.rgpdDemande.findMany({
    where: { traineeId: { in: [...stagiaires] } },
    select: { type: true, statut: true },
  });
  return demandes.some(bloque);
}
