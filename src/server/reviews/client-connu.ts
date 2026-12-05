/**
 * M15 : sur la fiche d'un avis SPONTANÉ, « l'adresse correspond à un client connu : oui / non ».
 * Comparaison par empreinte seulement : l'adresse n'est jamais affichée ni renvoyée.
 * « Connu » = une demande d'avis ou une demande de contact portent la même empreinte.
 */

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";

export type ClientConnu = "oui" | "non" | "inconnu";

export async function adresseCorrespondAClientConnu(
  contactEmailEnc: string | null,
): Promise<ClientConnu> {
  if (!contactEmailEnc) return "inconnu";
  try {
    const hash = hashEmailForLookup(normalizeEmail(decryptPii(contactEmailEnc)));
    if (!hash) return "inconnu";
    const [invitation, contact] = await Promise.all([
      prisma.reviewInvitation.findFirst({
        where: { publicCible: "client", emailHash: hash },
        select: { id: true },
      }),
      prisma.submission.findFirst({ where: { contactEmailHash: hash }, select: { id: true } }),
    ]);
    return invitation || contact ? "oui" : "non";
  } catch {
    return "inconnu";
  }
}
