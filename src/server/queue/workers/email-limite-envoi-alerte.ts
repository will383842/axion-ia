/**
 * Alerte console quand la limite d'envoi des e-mails (`limiter` du worker, 40/h) retient la file.
 *
 * Le limiteur BullMQ DIFFÈRE la prise des jobs : aucun e-mail n'est perdu ni doublé, mais
 * personne n'était prévenu qu'ils attendaient. Ici on LIT seulement (TTL du limiteur, nombre de
 * jobs en attente) : on ne touche ni la limite, ni un job, ni sa forme.
 *
 * ⛔ Pas d'e-mail pour cette alerte : il serait lui-même retenu par la limite. Alerte console
 * (`alertes_systeme`), sans `cibleId` (UUID ou absent). Au plus une par heure (marqueur Redis).
 * Fail-soft intégral : rien ne lève, une panne de l'alerte ne bloque jamais un envoi.
 */
import { Queue } from "bullmq";

import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";

import { getBullConnectionOrThrow } from "../connection";

export const CODE_ALERTE_LIMITE_ENVOI = "email_envois_retardes_limite";
const CLE_MARQUEUR = "alerte:email-limite-envoi";
const TTL_MARQUEUR_SEC = 3600;
const TITRE = "Envois d'e-mails retardés par la limite horaire";
export const INTERVALLE_SURVEILLANCE_MS = 5 * 60_000;

type FileLecture = Pick<Queue, "getRateLimitTtl" | "getWaitingCount">;

/** Rend vrai si une alerte a été créée maintenant. Ne lève jamais. */
export async function verifierLimiteEnvoi(file: FileLecture, max: number): Promise<boolean> {
  let marqueurPose = false;
  try {
    const ttl = await file.getRateLimitTtl(max);
    if (!(ttl > 0)) return false;
    const attente = await file.getWaitingCount();
    if (!(attente > 0)) return false;

    const pris = await redis.set(CLE_MARQUEUR, "1", "EX", TTL_MARQUEUR_SEC, "NX");
    if (pris !== "OK") return false;
    marqueurPose = true;

    const minutes = Math.max(1, Math.ceil(ttl / 60_000));
    const heure = new Date().toLocaleString("fr-FR", {
      timeZone: "Europe/Paris",
      dateStyle: "short",
      timeStyle: "short",
    });
    // Écriture directe : le service d'alertes tire tout le graphe applicatif (Server Actions,
    // `queues.ts`), que le worker ne doit pas charger (garde `graphe-worker.spec.ts`).
    // Déduplication : une alerte ouverte du même code suffit.
    const ouverte = await prisma.alerteSysteme.findFirst({
      where: { code: CODE_ALERTE_LIMITE_ENVOI, resolue: false, cibleId: null },
      select: { id: true },
    });
    if (ouverte) return false;
    await prisma.alerteSysteme.create({
      data: {
        code: CODE_ALERTE_LIMITE_ENVOI,
        niveau: "important",
        titre: TITRE,
        message: `Le ${heure}, ${attente} e-mail(s) attendent : la limite d'envoi (${max} par heure) retient la file, reprise dans environ ${minutes} min. Aucun e-mail n'est perdu ; ils partent au fil de l'eau.`,
        metadata: { enAttente: attente, limiteParHeure: max, reprisePrevueMin: minutes },
      },
    });
    const creee = true;
    return creee;
  } catch (err) {
    if (marqueurPose) {
      try {
        await redis.del(CLE_MARQUEUR);
      } catch {
        /* le marqueur expirera seul */
      }
    }
    console.error(
      `[email-worker] alerte limite d'envoi non émise (fail-soft) : ${err instanceof Error ? err.name : "erreur"}`,
    );
    return false;
  }
}

/**
 * Surveillance périodique, sans bloquer l'arrêt du processus. Rend la fonction d'arrêt.
 * File en LECTURE SEULE (aucun `add`), ouverte à la demande ; connexion Redis du worker.
 */
export function demarrerSurveillanceLimite(max: number): () => void {
  let file: Queue | null = null;
  const t = setInterval(() => {
    try {
      file ??= new Queue("emails", { connection: getBullConnectionOrThrow() });
      void verifierLimiteEnvoi(file, max);
    } catch {
      /* fail-soft : jamais d'effet sur les envois */
    }
  }, INTERVALLE_SURVEILLANCE_MS);
  t.unref?.();
  return () => {
    clearInterval(t);
    void file?.close().catch(() => {});
  };
}
