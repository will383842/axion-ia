/**
 * Trace d'envoi des e-mails à gabarit (REFONTE-447) : même modèle que les réponses écrites à la main
 * (verrou = « une transmission a commencé », marqueur = « le relais a accepté »), une clé par TÂCHE.
 * Une tâche reprise après un arrêt du worker n'envoie donc jamais une seconde fois.
 *
 * L'identifiant porte la date de création de la tâche : une nouvelle demande, même sous un `jobId`
 * déjà servi, a sa propre trace et part toujours. Aucune adresse ni aucun contenu dans Redis.
 */
import {
  TTL_MARQUEUR_ENVOYE_SEC,
  cleMarqueurEnvoiReponse,
  cleVerrouEnvoiReponse,
} from "@/lib/email/reponse-manuelle-etat";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { EmailLogStatus } from "../../../prisma/generated/client";

/** E-mails des apporteurs (dont la règle « appel réel ») et relances : comportement inchangé, aucune trace. */
const HORS_PERIMETRE = /apporteur|candidature-commercial|demande-appel|garde-collaborateur|relance/;

/** Identifiant de trace d'une tâche, ou `null` si elle n'est pas concernée. */
export function idTraceEnvoi(job: {
  id?: string | undefined;
  timestamp: number;
  data: { template: string; entityType?: string | undefined };
}): string | null {
  if (!job.id || HORS_PERIMETRE.test(job.data.template)) return null;
  if (/apporteur|PresentationEntreprise/i.test(job.data.entityType ?? "")) return null;
  return `${job.id}:${job.timestamp}`;
}

/**
 * À poser juste avant la transmission. `false` : la trace existe déjà (autre passage), ne pas envoyer.
 * Lève si Redis est muet : rien n'est parti, BullMQ réessaie.
 */
export async function noterEnvoiCommence(id: string): Promise<boolean> {
  const cle = cleVerrouEnvoiReponse("tache", id);
  // `null` est la SEULE réponse d'ioredis qui veut dire « la clé existe ».
  return (await redis.set(cle, "1", "EX", TTL_MARQUEUR_ENVOYE_SEC, "NX")) !== null;
}

/** Le relais a accepté. Ne lève jamais (un essai de plus renverrait l'e-mail). */
export async function noterEnvoiAccepte(id: string, messageId: string): Promise<void> {
  for (let i = 0; i < 3; i++) {
    try {
      await redis.set(
        cleMarqueurEnvoiReponse("tache", id),
        messageId,
        "EX",
        TTL_MARQUEUR_ENVOYE_SEC,
      );
      return;
    } catch {
      // Sans marqueur, la reprise lit le journal, sinon conclut « issue inconnue » : jamais un renvoi.
    }
  }
}

/** Le relais n'a rien pris : l'essai suivant peut partir. Ne lève jamais. */
export async function effacerEnvoiCommence(id: string): Promise<void> {
  for (let i = 0; i < 3; i++) {
    try {
      await redis.del(cleVerrouEnvoiReponse("tache", id));
      return;
    } catch {
      // La trace reste : au pire l'essai suivant conclura « issue inconnue », visible en console.
    }
  }
}

export type EnvoiPrecedent =
  | { etat: "aucun" | "inconnu" }
  | { etat: "accepte"; messageId: string | undefined; auJournal: boolean };

/** Ce qu'un passage précédent de CETTE tâche a fait. Lève si Redis ou la base est muet. */
export async function lireEnvoiPrecedent(
  id: string,
  job: { id?: string | undefined; timestamp: number },
): Promise<EnvoiPrecedent> {
  const messageId = await redis.get(cleMarqueurEnvoiReponse("tache", id));
  if (!messageId && !(await redis.get(cleVerrouEnvoiReponse("tache", id)))) {
    return { etat: "aucun" };
  }
  const ligne = await prisma.emailLog.findFirst({
    where: {
      jobId: job.id as string,
      status: { in: [EmailLogStatus.sent, EmailLogStatus.bounced] },
      sentAt: { gte: new Date(job.timestamp) },
    },
    select: { id: true },
  });
  if (!messageId && !ligne) return { etat: "inconnu" };
  return { etat: "accepte", messageId: messageId ?? undefined, auJournal: ligne !== null };
}
