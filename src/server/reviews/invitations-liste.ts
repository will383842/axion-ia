/** Lecture console des invitations (L9, L10) : adresse MASQUÉE, jamais en clair. */

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import {
  etatInvitation,
  masquerAdresse,
  type EtatInvitation,
  type PublicDemandes,
} from "@/lib/reviews/demandes";

export interface LigneInvitation {
  readonly id: string;
  readonly etat: EtatInvitation;
  readonly adresseMasquee: string;
  readonly role: string | null;
  readonly offre: string | null;
  readonly entreprise: string | null;
  readonly creeAt: Date;
  readonly envoyeeAt: Date | null;
  readonly relanceAt: Date | null;
  readonly utiliseeAt: Date | null;
  readonly expireAt: Date;
  readonly revocationMotif: string | null;
}

export async function listerInvitations(
  p: PublicDemandes,
  maintenant: Date = new Date(),
  limite = 200,
): Promise<LigneInvitation[]> {
  const lignes = await prisma.reviewInvitation.findMany({
    where: { publicCible: p === "clients" ? "client" : "collaborateur" },
    orderBy: { creeAt: "desc" },
    take: limite,
    select: {
      id: true,
      role: true,
      offre: true,
      entreprise: true,
      emailEnc: true,
      creeAt: true,
      envoyeeAt: true,
      relanceAt: true,
      utiliseeAt: true,
      expireAt: true,
      revoqueeAt: true,
      revocationMotif: true,
    },
  });
  return lignes.map((l) => {
    let adresse = "***";
    try {
      adresse = masquerAdresse(decryptPii(l.emailEnc));
    } catch {
      // clé absente : on n'affiche rien de plus qu'un masque complet
    }
    return {
      id: l.id,
      etat: etatInvitation(l, maintenant),
      adresseMasquee: adresse,
      role: l.role,
      offre: l.offre,
      entreprise: l.entreprise,
      creeAt: l.creeAt,
      envoyeeAt: l.envoyeeAt,
      relanceAt: l.relanceAt,
      utiliseeAt: l.utiliseeAt,
      expireAt: l.expireAt,
      revocationMotif: l.revocationMotif,
    };
  });
}
