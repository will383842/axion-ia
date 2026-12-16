/**
 * Le collaborateur s'est-il opposé aux e-mails ? Source UNIQUE pour `enregistrerDemandePage` (décision d'informer)
 * et `promesseQuatreHeures` (ce que la fiche promet). Adresse = e-mail du dossier `ApporteurReseau`.
 * Pas de dossier, adresse illisible ou contrôle impossible : « opposé » (dans le doute, on n'écrit pas).
 */
import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { estOpposee } from "@/server/email/opposition";

export async function collaborateurOppose(apporteurId: string | null): Promise<boolean> {
  if (!apporteurId) return true;
  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { email: true },
    });
    const adresse = a ? decryptPii(a.email) : null;
    if (!adresse) return true;
    return await estOpposee(adresse);
  } catch {
    return true;
  }
}
