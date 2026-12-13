// Fiche apporteur : le rendez-vous Calendly (« Échange apporteur d'affaires ») est-il rattaché
// à la fiche ? LECTURE SEULE — aucune écriture, aucun rattachement automatique ici (le
// rattachement manuel existe sur la page du rendez-vous).

import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { MOT_CLE_TYPE_APPEL_APPORTEUR } from "@/server/calendly/appel-apporteur";

export const PLAFOND_RENDEZ_VOUS_FICHE = 10;
/** Combien de rendez-vous apporteur non rattachés on relit pour comparer les empreintes. */
const PLAFOND_NON_RATTACHES_LUS = 300;

export type StatutRendezVousFiche = "a_venir" | "passe" | "annule";

export interface RendezVousDeLaFiche {
  id: string;
  /** Début du rendez-vous (null si Calendly ne l'a pas encore renseigné). */
  debut: Date | null;
  statut: StatutRendezVousFiche;
  typeNom: string;
}

export type RendezVousCalendlyDeLaFiche =
  | { etat: "sans_dossier" }
  | { etat: "rattaches"; rendezVous: RendezVousDeLaFiche[] }
  | { etat: "aucun"; nonRattaches: RendezVousDeLaFiche[] }
  | { etat: "lecture_impossible" };

interface LigneRdv {
  id: string;
  status: string;
  startTime: Date | null;
  eventTypeName: string;
}

export function statutDuRendezVous(l: LigneRdv, maintenant: Date): StatutRendezVousFiche {
  if (l.status === "canceled") return "annule";
  if (l.startTime && l.startTime.getTime() > maintenant.getTime()) return "a_venir";
  return "passe";
}

const versRdv = (l: LigneRdv, maintenant: Date): RendezVousDeLaFiche => ({
  id: l.id,
  debut: l.startTime,
  statut: statutDuRendezVous(l, maintenant),
  typeNom: l.eventTypeName,
});

const SELECT = { id: true, status: true, startTime: true, eventTypeName: true } as const;

export async function lireRendezVousCalendlyDeLaFiche(
  submissionId: string | null | undefined,
  maintenant: Date = new Date(),
): Promise<RendezVousCalendlyDeLaFiche> {
  if (!submissionId) return { etat: "sans_dossier" };
  try {
    const rattaches = await prisma.calendlyEvent.findMany({
      where: { linkedSubmissionId: submissionId },
      orderBy: { startTime: { sort: "desc", nulls: "last" } },
      take: PLAFOND_RENDEZ_VOUS_FICHE,
      select: SELECT,
    });
    if (rattaches.length > 0) {
      return { etat: "rattaches", rendezVous: rattaches.map((l) => versRdv(l, maintenant)) };
    }

    // Aucun rattaché : on cherche, sans rien écrire, les échanges apporteur orphelins de la
    // même adresse (comparaison par empreinte, comme le rattachement automatique).
    const fiche = await prisma.submission.findUnique({
      where: { id: submissionId },
      select: { contactEmailHash: true },
    });
    const empreinteFiche = fiche?.contactEmailHash ?? null;
    if (!empreinteFiche) return { etat: "aucun", nonRattaches: [] };

    const orphelins = await prisma.calendlyEvent.findMany({
      where: {
        linkedSubmissionId: null,
        linkedJobApplicationId: null,
        inviteeEmail: { not: null },
        // Même double verrou que le rattachement : type classé « apporteur » OU nom du type.
        OR: [
          { typeRendezVous: "apporteur" },
          { eventTypeName: { contains: MOT_CLE_TYPE_APPEL_APPORTEUR, mode: "insensitive" } },
        ],
      },
      orderBy: { startTime: { sort: "desc", nulls: "last" } },
      take: PLAFOND_NON_RATTACHES_LUS,
      select: { ...SELECT, inviteeEmail: true },
    });
    const nonRattaches = orphelins
      .filter((l) => hashEmailForLookup(l.inviteeEmail) === empreinteFiche)
      .slice(0, PLAFOND_RENDEZ_VOUS_FICHE)
      .map((l) => versRdv(l, maintenant));
    return { etat: "aucun", nonRattaches };
  } catch {
    // Aucun détail dans les journaux : l'erreur peut citer une adresse.
    console.warn("[fiche-apporteur] lecture des rendez-vous Calendly impossible");
    return { etat: "lecture_impossible" };
  }
}
