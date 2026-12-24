/**
 * La copie de convocation groupée (L5f), relue AU DÉPART.
 *
 * Préparée par `copies-convocation-entreprise.ts`, elle attend une validation : entre-temps
 * la session peut être annulée ou déplacée, un stagiaire nommé sorti, une pièce remplacée.
 * Ne concerne que la charge `copieEntreprise` qui porte ses `inscriptions` : la convocation
 * du stagiaire et les anciennes copies par inscription partent comme avant.
 *
 * Aucun `try/catch` : une lecture en panne LÈVE (rien ne part, réessai, échec visible au
 * journal), comme pour la relance de devis. Motifs sans nom ni adresse.
 *
 * ⚠️ Trajet du worker : ni `server-only`, ni Next, ni `queues.ts`.
 */

import { prisma } from "@/lib/prisma";
import { estInscriptionActive } from "@/server/qualiopi/inscriptions/inscriptions-actives";
import { fmtDate, lieuSiConnu, payeurDe } from "@/server/qualiopi/notifications/champs-convocation";
import type { JobAuDepart } from "./relecture-au-depart";

/** La clé de rangement d'une pièce (`documentPdfKey`) : son numéro, unique, l'identifie. */
const CLE_PIECE = /^documents\/\d{4}\/[a-z_]+\/(.+)\.pdf$/;

const MOTIF_STAGIAIRE =
  "un stagiaire cité n'est plus inscrit à cette session pour cette entreprise";
const MOTIF_SESSION_EFFACEE = "la session n'existe plus";

async function motifSessionOuStagiaires(
  job: JobAuDepart,
  charge: Record<string, unknown>,
  ids: readonly string[],
): Promise<string | null> {
  const inscriptions = await prisma.enrollment.findMany({
    where: { id: { in: [...ids] } },
    select: {
      id: true,
      statut: true,
      clientId: true,
      trainee: { select: { deletedAt: true } },
      session: {
        select: {
          statut: true,
          interEntreprises: true,
          clientId: true,
          dateDebut: true,
          dateFin: true,
          lieuType: true,
          lieuIntitule: true,
          lieuAdresse: true,
          lieuCodePostal: true,
          lieuVille: true,
          lieuSalle: true,
          lieuVisioUrl: true,
        },
      },
    },
  });
  const session = inscriptions[0]?.session;
  if (session === undefined) {
    if (job.entityType === "TrainingSession" && job.entityId) {
      const s = await prisma.trainingSession.findUnique({
        where: { id: job.entityId },
        select: { id: true },
      });
      if (s === null) return MOTIF_SESSION_EFFACEE;
    }
    return MOTIF_STAGIAIRE;
  }
  if (session.statut === "annulee") return "la session est annulée";
  if (session.statut === "reportee") return "la session est reportée";
  if (
    charge["dateDebut"] !== fmtDate(session.dateDebut) ||
    charge["dateFin"] !== fmtDate(session.dateFin)
  ) {
    return "les dates de la session ont changé";
  }
  if (charge["lieu"] !== lieuSiConnu(session).lieu) return "le lieu de la session a changé";

  // Copie préparée sans `entrepriseId` : les stagiaires doivent au moins partager la même.
  const entreprise = charge["entrepriseId"] ?? payeurDe(inscriptions[0]!);
  const toujoursLa =
    inscriptions.length === new Set(ids).size &&
    inscriptions.every(
      (i) =>
        estInscriptionActive(i.statut) &&
        i.trainee.deletedAt === null &&
        payeurDe(i) === entreprise,
    );
  return toujoursLa ? null : MOTIF_STAGIAIRE;
}

async function motifPieces(job: JobAuDepart): Promise<string | null> {
  // La charge du job BullMQ porte les pièces jointes : le worker la passe entière.
  const { attachments } = job as JobAuDepart & {
    attachments?: ReadonlyArray<{ r2Key: string }>;
  };
  if (!attachments || attachments.length === 0) return "les pièces jointes sont absentes";
  for (const { r2Key } of attachments) {
    const numero = CLE_PIECE.exec(r2Key)?.[1];
    if (numero === undefined) return "une pièce jointe n'est pas identifiable";
    const piece = await prisma.documentGenere.findUnique({
      where: { numero },
      select: { annuleeAt: true, remplaceeParNumero: true },
    });
    if (piece === null) return `la pièce jointe ${numero} n'existe plus`;
    if (piece.annuleeAt !== null) return `la pièce jointe ${numero} est annulée`;
    if (piece.remplaceeParNumero !== null) return `la pièce jointe ${numero} est remplacée`;
  }
  return null;
}

export async function relireCopieConvocation(job: JobAuDepart): Promise<string | null> {
  const charge = (job.payload ?? {}) as Record<string, unknown>;
  const ids = charge["inscriptions"];
  if (charge["copieEntreprise"] !== true || !Array.isArray(ids) || ids.length === 0) return null;
  const motif = await motifSessionOuStagiaires(
    job,
    charge,
    ids.filter((id): id is string => typeof id === "string"),
  );
  return motif ?? motifPieces(job);
}
