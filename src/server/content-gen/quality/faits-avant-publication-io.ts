/**
 * Branchement de `faits-avant-publication` sur le worker de publication (audit G7, M6, M10).
 * Un seul appel côté worker. Aucune migration, aucune forme de job BullMQ modifiée : la fiche
 * repasse « pending » avec le motif, comme les autres barrières de publication.
 */

import { prisma } from "@/lib/prisma";
import { logStep, logStepError } from "@/server/content-gen/shared/generation-log";
import {
  chiffreDansExtraitActif,
  controlerChiffresDansExtrait,
  type ControleChiffres,
} from "../fact-check/chiffres-dans-extrait";
import { attendreExtraits, extraitDe } from "../links/extraits-sources";
import { controlerFaitsAvantPublication, texteNuDuCorps } from "./faits-avant-publication";

/**
 * Rend `true` si l'article est RETENU (le worker doit s'arrêter). Sinon remplace `output.bodyHtml`
 * par le corps sans les phrases chiffrées non sourcées. N'agit pas sur un article déjà inséré
 * ni sur une approbation humaine (`reviewedBy`), qui reste un feu vert délibéré.
 */
interface ArgsFaits {
  readonly cgJobId: string;
  readonly reviewQueueId: string;
  readonly contentType: string;
  readonly output: Record<string, unknown>;
  readonly inputPayload: unknown;
  readonly reviewNotes: string | null;
}

export async function appliquerFaitsAvantPublication(args: ArgsFaits): Promise<boolean> {
  const decision = controlerFaitsAvantPublication({
    contentType: args.contentType,
    output: args.output,
    inputPayload: args.inputPayload,
  });
  if (decision.action === "publier") {
    if (decision.phrasesRetirees.length > 0) {
      args.output["bodyHtml"] = decision.bodyHtml;
      // `bodyText` (texte nu du corps, écrit par les générateurs d'actualités) est publié tel quel
      // (version Markdown pour les robots, résumé de la page actualité) : sans resynchronisation,
      // les phrases retirées du HTML resteraient en ligne par cette voie.
      if (typeof args.output["bodyText"] === "string") {
        args.output["bodyText"] = texteNuDuCorps(decision.bodyHtml);
      }
      await logStep(
        args.cgJobId,
        "validation",
        `${decision.phrasesRetirees.length} phrase(s) chiffrée(s) sans source retirée(s) avant publication`,
        { retirees: decision.phrasesRetirees.slice(0, 10) },
      );
    }
    if (chiffreDansExtraitActif()) {
      const controle = await controlerChiffres(args);
      const premier = controle?.absents[0];
      if (controle && premier) {
        const motif =
          `chiffre ${premier.nombre} absent de l'extrait de sa source : « ${premier.phrase} »`.slice(
            0,
            300,
          );
        return retenir(args, "chiffre-absent-extrait", motif, {
          absents: controle.absents.slice(0, 10),
        });
      }
    }
    return false;
  }
  return retenir(args, decision.code, decision.motif, decision.detail);
}

/** AUD-L5b-1. `null` si le contrôle est impossible : une vérification impossible ne retient jamais. */
async function controlerChiffres(args: ArgsFaits): Promise<ControleChiffres | null> {
  try {
    await attendreExtraits();
    const html = args.output["bodyHtml"];
    const controle = controlerChiffresDansExtrait(typeof html === "string" ? html : "", extraitDe);
    if (controle.absents.length === 0 && controle.nonVerifiables.length > 0) {
      await logStep(
        args.cgJobId,
        "validation",
        `${controle.nonVerifiables.length} chiffre(s) non vérifiable(s) contre les extraits`,
        { nonVerifiables: controle.nonVerifiables.slice(0, 10) },
      );
    }
    return controle;
  } catch (err) {
    console.warn(
      "[faits-avant-publication] contrôle chiffre/extrait impossible :",
      err instanceof Error ? err.message : String(err),
    );
    return null;
  }
}

async function retenir(
  args: ArgsFaits,
  code: string,
  motif: string,
  detail: Readonly<Record<string, unknown>>,
): Promise<true> {
  await logStepError(args.cgJobId, "validation", `Publication refusée : ${motif}`, {
    code,
    ...detail,
  });
  await prisma.contentGenJob.update({
    where: { id: args.cgJobId },
    data: { status: "needs_review", errorMessage: `faits_${code}`.slice(0, 500) },
  });
  await prisma.reviewQueue.update({
    where: { id: args.reviewQueueId },
    data: {
      status: "pending",
      reviewNotes: [args.reviewNotes?.slice(0, 500), `[faits avant publication] ${motif}`]
        .filter(Boolean)
        .join("\n")
        .slice(0, 1000),
    },
  });
  return true;
}
