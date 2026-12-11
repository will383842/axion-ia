/**
 * Réseau d'apporteurs — le registre d'opposition (`email_oppositions`), consulté avant tout
 * e-mail à l'entreprise présentée (contrat art. 3.3 bis d). Aucun `server-only` : atteint par le worker.
 */

import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

/** L'adresse est-elle au registre d'opposition (`emailOpposition`) ? Une panne de lecture LÈVE : l'appelant n'envoie rien. */
export async function adresseEnOpposition(email: string): Promise<boolean> {
  const hash = hashEmailForLookup(email);
  if (!hash) return false;
  const ligne = await prisma.emailOpposition.findUnique({
    where: { emailHash: hash },
    select: { id: true },
  });
  return ligne !== null;
}
