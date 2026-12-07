/**
 * [E8b] Rattache une visio réservée à la demande écrite que la même entreprise a envoyée depuis la
 * page d'un collaborateur.
 *
 * Seule l'adresse CONFIRMÉE par l'API Calendly est passée ici (jamais celle d'une capture
 * publique). Aucun écrasement : chaque écriture porte sa condition « vide » dans la requête
 * (`updateMany … null`). Aucun e-mail, aucune notification. Interrupteur `equipe.visio_rattachee`
 * éteint : rien n'est lu ni écrit. Sans dépendance Next : tourne aussi dans le worker.
 */
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { slugDeLaPageDeOrigine } from "./origine-page";

const FENETRE_JOURS = 30;

export interface ArgsRattacherVisio {
  eventId: string;
  inviteeEmail: string | null | undefined;
  utmTerm: string | null | undefined;
  utmContent: string | null | undefined;
  startTime: Date | null | undefined;
  capturedAt: Date;
}

export type ResultatRattachementVisio =
  | { rattachee: true; lienPose: boolean }
  | {
      rattachee: false;
      motif: "eteint" | "sans_adresse" | "aucune_demande" | "incoherence" | "deja_rattachee";
    };

export async function rattacherVisioDemandePage(
  a: ArgsRattacherVisio,
): Promise<ResultatRattachementVisio> {
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.visioRattachee))) {
    return { rattachee: false, motif: "eteint" };
  }
  const hash = hashEmailForLookup(a.inviteeEmail);
  if (!hash) return { rattachee: false, motif: "sans_adresse" };

  const debut = new Date(a.capturedAt.getTime() - FENETRE_JOURS * 86_400_000);
  const subs = await prisma.submission.findMany({
    where: { contactEmailHash: hash, submittedAt: { gte: debut, lte: a.capturedAt } },
    orderBy: { submittedAt: "desc" },
    select: { id: true, submittedAt: true },
    take: 20,
  });
  if (subs.length === 0) return { rattachee: false, motif: "aucune_demande" };

  const demandes = await prisma.teamMemberDemande.findMany({
    where: { submissionId: { in: subs.map((s) => s.id) }, calendlyEventId: null },
    select: { id: true, submissionId: true, memberId: true },
  });
  // La plus récente : `subs` est déjà trié du plus récent au plus ancien.
  const ligne = subs
    .map((s) => demandes.find((d) => d.submissionId === s.id))
    .find((d) => d !== undefined);
  if (!ligne) return { rattachee: false, motif: "aucune_demande" };

  // Une réservation qui désigne une AUTRE page que celle de la demande n'est rattachée à rien.
  const slugOrigine = slugDeLaPageDeOrigine({
    utmTerm: a.utmTerm ?? null,
    utmContent: a.utmContent ?? null,
  });
  if (slugOrigine) {
    const m = await prisma.teamMember.findUnique({
      where: { id: ligne.memberId },
      select: { slug: true, previousSlugs: true },
    });
    const memes = m ? [m.slug, ...m.previousSlugs] : [];
    if (!memes.includes(slugOrigine)) {
      console.warn("[equipe-visio] origine incohérente, aucun rattachement", {
        demandeId: ligne.id,
      });
      return { rattachee: false, motif: "incoherence" };
    }
  }

  const d = await prisma.teamMemberDemande.updateMany({
    where: { id: ligne.id, calendlyEventId: null },
    data: { calendlyEventId: a.eventId },
  });
  if (d.count !== 1) return { rattachee: false, motif: "deja_rattachee" };

  // Le lien de la réservation n'est posé que si elle n'est rattachée à rien.
  const l = await prisma.calendlyEvent.updateMany({
    where: { id: a.eventId, linkedSubmissionId: null, linkedJobApplicationId: null },
    data: { linkedSubmissionId: ligne.submissionId },
  });
  const lienPose = l.count === 1;
  try {
    await prisma.teamMemberEvent.create({
      data: {
        memberId: ligne.memberId,
        action: "demande.visio_rattachee",
        actor: "systeme",
        details: { demandeId: ligne.id, lienPose },
      },
    });
  } catch {
    console.error("[equipe-visio] événement non écrit");
  }
  return { rattachee: true, lienPose };
}
