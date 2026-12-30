/**
 * Dernier filet avant une publication SANS relecture humaine : la question fermée de
 * `fact-check/question-finale` au vérificateur de faits (même réservation de dépense, même registre).
 * Le verdict est gardé dans le JSON du job : le même texte n'est jamais repayé.
 *
 * L'appelant ne l'appelle que sans `reviewedBy` et la relecture levée : une décision humaine n'est
 * jamais bloquée, et réglages éteints aucun appel ne part. Réponse « oui », absente ou illisible,
 * panne, plafond atteint : l'article reste à relire. Ne lève jamais.
 */

import { prisma } from "@/lib/prisma";
import type { Prisma } from "../../../../prisma/generated/client";
import { champsPubliesDeLaSortie, sansTextesMaison } from "../fact-check/phrases-sans-preuve";
import {
  empreinteQuestionFinale,
  JETONS_REPONSE_QUESTION,
  lireReponseQuestionFinale,
  preparerQuestionFinale,
  type ReponseQuestionFinale,
} from "../fact-check/question-finale";
import {
  CLE_QUESTION_FINALE,
  lireVerdictQuestionFinale,
  type VerdictQuestionFinale,
} from "../fact-check/memoire-verification-finale";
import { poserQuestionAuVerificateur } from "../fact-check/verificateur-deux-phases";
import { lirePhrasesVerifiees } from "../fact-check/verifier-phrases-sans-preuve";
import { texteDepeche, type EntreePhrasesSansPreuve } from "./phrases-sans-preuve-publication";

export interface EntreeQuestionFinale extends EntreePhrasesSansPreuve {
  readonly jobId: string;
  /** Titre et métas tels qu'ils partiront (ils peuvent différer de ceux de la sortie). */
  readonly textesFinaux?: ReadonlyArray<string>;
}

function motif(cause: string): string {
  return `[question finale] article gardé à relire. ${cause}. Approuvez-le après lecture, sinon corrigez ou écartez-le.`;
}

function decider(r: ReponseQuestionFinale): string | null {
  if (!r.reste) return null;
  const citees = r.phrases.map((p) => `« ${p} »`).join(" ; ");
  return motif(
    `Le vérificateur signale une promesse ou un client non prouvé${citees ? ` : ${citees}` : " (sans citer la phrase)"}`,
  );
}

/** Ajoute le verdict au JSON du job, relu en base : les retouches en mémoire ne sont pas écrites. */
async function garderVerdict(jobId: string, verdict: VerdictQuestionFinale): Promise<void> {
  try {
    const job = await prisma.contentGenJob.findUnique({
      where: { id: jobId },
      select: { outputJsonRaw: true },
    });
    const sortie = job?.outputJsonRaw;
    if (typeof sortie !== "object" || sortie === null || Array.isArray(sortie)) return;
    await prisma.contentGenJob.update({
      where: { id: jobId },
      data: {
        outputJsonRaw: {
          ...sortie,
          [CLE_QUESTION_FINALE]: verdict,
        } as unknown as Prisma.InputJsonValue,
      },
    });
  } catch {
    // Mémoire au mieux : sa perte ne change pas le verdict, seulement le coût d'une relance.
  }
}

export async function retenueParQuestionFinale(e: EntreeQuestionFinale): Promise<string | null> {
  try {
    const textes = [
      ...new Set(
        [...(e.textesFinaux ?? []), ...champsPubliesDeLaSortie(e.output)]
          .map(sansTextesMaison)
          .filter((t) => t !== ""),
      ),
    ];
    const demande = preparerQuestionFinale({
      textes,
      confirmees: lirePhrasesVerifiees(e.output)
        .filter((p) => p.genre === "client-nomme" && p.verdict === "confirmee")
        .map((p) => p.phrase),
      depeche: texteDepeche(e),
    });
    if (!demande) return motif("Texte trop long pour être examiné en entier par le vérificateur");
    const empreinte = empreinteQuestionFinale(demande);
    const deja = lireVerdictQuestionFinale(e.output, empreinte);
    if (deja) return decider(deja);
    const brute = await poserQuestionAuVerificateur({
      jobId: e.jobId,
      contentType: e.contentType,
      system: demande.system,
      user: demande.user,
      maxTokens: JETONS_REPONSE_QUESTION,
    });
    const lue = lireReponseQuestionFinale(brute);
    if (!lue) return motif("Réponse du vérificateur absente ou illisible");
    await garderVerdict(e.jobId, {
      empreinte,
      verifieLe: new Date().toISOString(),
      reste: lue.reste,
      phrases: lue.phrases,
    });
    return decider(lue);
  } catch (err) {
    return motif(
      `Vérificateur indisponible (${(err instanceof Error ? err.message : "erreur inconnue").slice(0, 200)})`,
    );
  }
}
