// Les réservations liées à un CANDIDAT apporteur, pour un rôle à qui la rubrique
// « Apporteurs d'affaires » est fermée : il voit que le créneau est pris, pas par qui.
// Rien n'est effacé ni modifié : seul l'affichage change.

import { prisma } from "@/lib/prisma";
import { FILTRE_APPORTEUR_PRISMA } from "@/lib/commercial-application/est-apporteur";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { estRendezVousApporteur } from "@/server/calendly/appel-apporteur";

/** Ce qui s'affiche à la place du nom, du titre et des coordonnées. */
export const LIBELLE_CRENEAU_MASQUE = "Réservé";

export interface ReservationAClasser {
  id: string;
  eventTypeName: string;
  typeRendezVous?: string | null | undefined;
  linkedSubmissionId?: string | null | undefined;
  inviteeEmail?: string | null | undefined;
}

function empreinteDe(email: string | null | undefined): string | null {
  try {
    return hashEmailForLookup(email ?? null);
  } catch {
    return null;
  }
}

/**
 * Les identifiants des réservations liées à un candidat apporteur : par le type du
 * rendez-vous, par la fiche rattachée, ou par l'adresse de l'invité. UNE lecture groupée.
 */
export async function reservationsDeCandidats(
  lignes: ReadonlyArray<ReservationAClasser>,
): Promise<Set<string>> {
  const resultat = new Set<string>();
  const reste: Array<{ id: string; fiche: string | null; empreinte: string | null }> = [];
  for (const l of lignes) {
    if (estRendezVousApporteur(l)) {
      resultat.add(l.id);
      continue;
    }
    const fiche = l.linkedSubmissionId ?? null;
    const empreinte = empreinteDe(l.inviteeEmail);
    if (fiche || empreinte) reste.push({ id: l.id, fiche, empreinte });
  }
  if (reste.length === 0) return resultat;

  const fiches = [...new Set(reste.flatMap((r) => (r.fiche ? [r.fiche] : [])))];
  const empreintes = [...new Set(reste.flatMap((r) => (r.empreinte ? [r.empreinte] : [])))];
  const candidats = await prisma.submission.findMany({
    where: {
      ...FILTRE_APPORTEUR_PRISMA,
      OR: [{ id: { in: fiches } }, { contactEmailHash: { in: empreintes } }],
    },
    select: { id: true, contactEmailHash: true },
  });
  const ids = new Set(candidats.map((c) => c.id));
  const adresses = new Set(candidats.flatMap((c) => c.contactEmailHash ?? []));
  for (const r of reste) {
    if ((r.fiche && ids.has(r.fiche)) || (r.empreinte && adresses.has(r.empreinte))) {
      resultat.add(r.id);
    }
  }
  return resultat;
}

/** La même question pour UNE réservation, par son identifiant. */
export async function estReservationDeCandidat(id: string): Promise<boolean> {
  const ligne = await prisma.calendlyEvent.findUnique({
    where: { id },
    select: {
      id: true,
      eventTypeName: true,
      typeRendezVous: true,
      linkedSubmissionId: true,
      inviteeEmail: true,
    },
  });
  if (!ligne) return false;
  return (await reservationsDeCandidats([ligne])).has(ligne.id);
}
