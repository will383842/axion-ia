// La demande de changement de compte en cours, pour la redire après l'envoi : la fin du nouveau numéro
// et l'adresse (masquée) où le message est parti. Jamais l'IBAN entier. Serveur.
import "server-only";

import { masquerAdresse } from "@/lib/email/templates/apporteur-coordonnees";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";

import { TEXTES_DEMANDE_V10 as T } from "../textes-v10/fin";

/** Deux phrases toutes faites : elles partent à un composant du navigateur. */
export interface NouveauCompte {
  readonly ligne: string;
  readonly message: string | null;
}

/** `null` si illisible : la carte reste celle d'avant, jamais une panne. Bornée à CET apporteur. */
export async function lireNouveauCompte(
  apporteurId: string,
  demandeId: string,
): Promise<NouveauCompte | null> {
  try {
    const demande = await prisma.apporteurChangementIban.findFirst({
      where: { id: demandeId, apporteurId },
      select: { ibanFin4: true },
    });
    if (!demande) return null;
    const fiche = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { email: true },
    });
    const email = fiche ? decryptPii(fiche.email) : null;
    return {
      ligne: T.nouveauCompte(demande.ibanFin4),
      message: email ? T.messageEnvoye(masquerAdresse(email)) : null,
    };
  } catch (e) {
    signalerErreurReseau("mon compte : demande de changement illisible", e);
    return null;
  }
}
