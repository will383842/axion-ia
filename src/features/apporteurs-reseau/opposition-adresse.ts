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

/**
 * Parmi ces présentations, celles dont la personne est au registre : le REPÈRE de la console. Une
 * lecture en échec ne montre rien (l'envoi, lui, relit le registre et ne part pas).
 */
export async function presentationsOpposees(
  lignes: ReadonlyArray<{ id: string; personneEmail: string | null }>,
): Promise<Set<string>> {
  try {
    const opposees = await Promise.all(
      lignes.map(async (l) =>
        l.personneEmail && (await adresseEnOpposition(l.personneEmail)) ? l.id : null,
      ),
    );
    return new Set(opposees.filter((id): id is string => id !== null));
  } catch {
    return new Set();
  }
}
