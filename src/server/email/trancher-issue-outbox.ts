/**
 * S6-SORTIE — le fondateur tranche un envoi de la corbeille d'issue INCONNUE : « parti » ou
 * « non parti ». Rien n'est envoyé ici.
 *
 * La règle qui dit qu'une ligne est d'issue inconnue est celle du balayage
 * (`trancherApprouveAncien`) : un seul juge.
 */

import { prisma } from "@/lib/prisma";
import { lireDernierJournal } from "@/server/email/email-log";
import { masquerLienSignaturePayload } from "@/server/email/masquer-lien-signature-payload";
import {
  AGE_APPROUVE_ABANDONNE_MIN,
  FileInjoignable,
  cleTacheOutbox,
  trancherApprouveAncien,
  type EtatTacheOutbox,
} from "@/server/email/outbox-en-cours";
import { EmailLogStatus, type Prisma } from "../../../prisma/generated/client";

/** Motif écrit au journal quand le fondateur dit que l'e-mail n'est pas parti. */
export const MOTIF_NON_PARTI_A_LA_MAIN = "Vérifié à la main : non parti";

export type VerdictIssue = "parti" | "non_parti";

export interface IssueInconnue {
  id: string;
  template: string;
  recipient: string;
  sujet: string;
  approuveAt: Date;
}

export interface ListeIssuesInconnues {
  lignes: IssueInconnue[];
  /** `true` : la file n'a pas répondu ; la liste vient du seul journal, rien n'est tranchable. */
  fileInjoignable: boolean;
}

export type ResultatIssue =
  | { ok: true; template: string; devisBrouillonId: string | null }
  | { ok: false; raison: "introuvable" | "pas_inconnue" | "file_injoignable" | "etat_change" };

/** Lève pour annuler la transaction : une des deux lignes a changé entre lecture et écriture. */
class EtatChange extends Error {}

function limiteAge(maintenant: Date): Date {
  return new Date(maintenant.getTime() - AGE_APPROUVE_ABANDONNE_MIN * 60_000);
}

/** Import tardif : `queues.ts` (BullMQ) n'est chargé que s'il y a une ligne à examiner. */
async function lireTache(cle: string): Promise<EtatTacheOutbox> {
  const { lireEtatTacheOutbox } = await import("@/server/queue/queues");
  return lireEtatTacheOutbox(cle);
}

export async function listerIssuesInconnues(
  maintenant: Date = new Date(),
): Promise<ListeIssuesInconnues> {
  const anciennes = await prisma.emailOutbox.findMany({
    where: { statut: "approuve", approuveAt: { lt: limiteAge(maintenant) }, effaceLe: null },
    orderBy: { approuveAt: "asc" },
    take: 200,
    select: { id: true, template: true, recipient: true, sujet: true, approuveAt: true },
  });

  // Une seule lecture du journal pour toutes les lignes (la plus récente par tâche), comme le
  // balayage. Une panne ici lève.
  const dernierParTache = new Map<string, { id: string; status: string; error: string | null }>();
  if (anciennes.length > 0) {
    const journaux = await prisma.emailLog.findMany({
      where: { jobId: { in: anciennes.map((a) => cleTacheOutbox(a.id)) } },
      orderBy: { createdAt: "desc" },
      select: { id: true, jobId: true, status: true, error: true },
    });
    for (const j of journaux) {
      if (j.jobId !== null && !dernierParTache.has(j.jobId)) dernierParTache.set(j.jobId, j);
    }
  }

  const lignes: IssueInconnue[] = [];
  let fileInjoignable = false;
  for (const a of anciennes) {
    const approuveAt = a.approuveAt;
    if (approuveAt === null) continue;
    const cle = cleTacheOutbox(a.id);
    const journal = dernierParTache.get(cle) ?? null;
    const juger = (tache: EtatTacheOutbox) =>
      trancherApprouveAncien({ tache, journal, approuveAt, maintenant }) === "issue_inconnue";
    // Le journal d'abord : la file n'est interrogée que pour les lignes au motif douteux.
    if (!juger("absente")) continue;
    if (!fileInjoignable) {
      try {
        if (!juger(await lireTache(cle))) continue;
      } catch (e) {
        if (!(e instanceof FileInjoignable)) throw e;
        fileInjoignable = true;
      }
    }
    lignes.push({ ...a, approuveAt });
  }
  return { lignes, fileInjoignable };
}

/**
 * Tranche une ligne. Tout est relu au moment du geste, puis les deux écritures partent dans UNE
 * transaction, chacune conditionnée à l'état lu.
 */
export async function trancherIssueOutbox(args: {
  id: string;
  verdict: VerdictIssue;
  maintenant?: Date;
}): Promise<ResultatIssue> {
  const { id, verdict } = args;
  const maintenant = args.maintenant ?? new Date();

  const ligne = await prisma.emailOutbox.findUnique({
    where: { id },
    select: {
      template: true,
      payload: true,
      statut: true,
      approuveAt: true,
      effaceLe: true,
      entityType: true,
      entityId: true,
    },
  });
  if (!ligne || ligne.effaceLe !== null) return { ok: false, raison: "introuvable" };
  const approuveAt = ligne.approuveAt;
  if (ligne.statut !== "approuve" || approuveAt === null || approuveAt >= limiteAge(maintenant)) {
    return { ok: false, raison: "pas_inconnue" };
  }

  const cle = cleTacheOutbox(id);
  const journal = await lireDernierJournal(cle);
  let tache: EtatTacheOutbox;
  try {
    tache = await lireTache(cle);
  } catch (e) {
    if (e instanceof FileInjoignable) return { ok: false, raison: "file_injoignable" };
    throw e;
  }
  if (
    journal === null ||
    trancherApprouveAncien({ tache, journal, approuveAt, maintenant }) !== "issue_inconnue"
  ) {
    return { ok: false, raison: "pas_inconnue" };
  }

  const masque = masquerLienSignaturePayload(ligne.template, ligne.payload);
  try {
    await prisma.$transaction(async (tx) => {
      const journalEcrit = await tx.emailLog.updateMany({
        where: { id: journal.id, status: journal.status as EmailLogStatus, error: journal.error },
        data:
          verdict === "parti"
            ? { status: EmailLogStatus.sent, sentAt: approuveAt, error: null, failedAt: null }
            : { status: EmailLogStatus.cancelled, error: MOTIF_NON_PARTI_A_LA_MAIN },
      });
      if (journalEcrit.count !== 1) throw new EtatChange();

      const ligneEcrite = await tx.emailOutbox.updateMany({
        where: { id, statut: "approuve", approuveAt },
        data:
          verdict === "parti"
            ? {
                statut: "envoye",
                envoyeAt: approuveAt,
                ...(masque.modifie ? { payload: masque.payload as Prisma.InputJsonValue } : {}),
              }
            : { statut: "a_valider", approuveAt: null, approuveById: null },
      });
      if (ligneEcrite.count !== 1) throw new EtatChange();
    });
  } catch (e) {
    if (e instanceof EtatChange) return { ok: false, raison: "etat_change" };
    throw e;
  }

  return {
    ok: true,
    template: ligne.template,
    devisBrouillonId: verdict === "parti" ? await devisResteBrouillon(ligne.template, ligne) : null,
  };
}

/** L'e-mail du devis est parti mais le devis est resté en brouillon : son identifiant. */
async function devisResteBrouillon(
  template: string,
  ligne: { entityType: string | null; entityId: string | null },
): Promise<string | null> {
  if (template !== "devis-envoi" || ligne.entityType !== "Devis" || !ligne.entityId) return null;
  try {
    const devis = await prisma.devis.findUnique({
      where: { id: ligne.entityId },
      select: { statut: true },
    });
    return devis?.statut === "brouillon" ? ligne.entityId : null;
  } catch {
    // Les écritures sont faites : une lecture en panne ne doit pas faire croire à un échec.
    return null;
  }
}
