/**
 * Lot 3 du changement d'e-mail : la LECTURE de l'écran « Mon adresse e-mail ».
 *
 * Interrupteur éteint : rien n'est lu, l'écran n'existe pas (`null`). Table absente (P2021) ou toute erreur :
 * `null` aussi (la section disparaît, l'espace reste entier). Rend l'adresse MASQUÉE et l'échéance d'une demande
 * en attente, jamais l'adresse entière, jamais un lien.
 */
import { masquerAdresse } from "@/lib/email/templates/apporteur-coordonnees";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { changementEmailActif } from "@/features/apporteurs-reseau/interrupteur-changement-email";
import {
  confirmationExpiree,
  echeanceConfirmation,
} from "@/features/apporteurs-reseau/changement-email-regles";
import { jourEnLettres, jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";

export interface VueEmail {
  readonly adresseMasquee: string;
  readonly enAttente: {
    readonly demandeId: string;
    readonly nouveauMasque: string;
    /** « 14 h 05 » (fuseau de Paris), avec le jour si ce n'est pas aujourd'hui. */
    readonly jusqua: string;
  } | null;
}

function heureLisible(d: Date, maintenant: Date): string {
  const jour = (x: Date) => x.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
  const h = d
    .toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" })
    .replace(":", " h ");
  return jour(d) === jour(maintenant) ? h : `${jourEnLettres(jourParisDe(d), false)}, ${h}`;
}

function tableAbsente(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: unknown }).code === "P2021";
}

export async function lireVueEmail(apporteurId: string): Promise<VueEmail | null> {
  if (!changementEmailActif()) return null;
  try {
    const fiche = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { email: true },
    });
    const adresse = fiche ? decryptPii(fiche.email) : null;
    if (!adresse) return null;
    const maintenant = new Date();
    const d = await prisma.apporteurChangementEmail.findFirst({
      where: { apporteurId, statut: "a_confirmer" },
      orderBy: { demandeeAt: "desc" },
      select: { id: true, nouveauMasque: true, demandeeAt: true },
    });
    const enAttente =
      d && !confirmationExpiree({ statut: "a_confirmer", demandeeAt: d.demandeeAt }, maintenant)
        ? {
            demandeId: d.id,
            nouveauMasque: d.nouveauMasque,
            jusqua: heureLisible(echeanceConfirmation(d.demandeeAt), maintenant),
          }
        : null;
    return { adresseMasquee: masquerAdresse(adresse), enAttente };
  } catch (err) {
    // Table absente (P2021, avant la migration) : l'écran disparaît sans bruit ; toute autre erreur est signalée.
    if (!tableAbsente(err)) signalerErreurReseau("lecture de Mon adresse e-mail", err);
    return null;
  }
}
