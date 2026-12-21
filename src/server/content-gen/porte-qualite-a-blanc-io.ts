/**
 * Porte qualité « à blanc » pour une fiche de la file de relecture : lit le job, juge le TEXTE comme
 * le worker de publication le fera, et n'écrit RIEN (ni verdict, ni intention, ni fiche).
 *
 * Échec OUVERT ici, volontairement : le worker reste le point final fermé ; un bouton qui casse sur
 * une panne de lecture ne protège rien de plus. (Pas de `server-only` : le module est importé par
 * des tests Vitest sans le plugin Next.)
 */

import { prisma } from "@/lib/prisma";
import { readContentGenConfigDirect } from "@/server/content-gen/config-store";
import { getCatalogue } from "@/server/content-gen/links/internal-link-catalog";
import { evaluerTexteABlanc, messageRetenue } from "@/server/content-gen/porte-qualite/a-blanc";
import {
  empreinteForme,
  type AnalyseForme,
} from "@/server/content-gen/porte-qualite/derogation-forme";
import {
  CLE_CONFIG_PORTE,
  reglagesDepuisConfig,
  reglagesStockesValides,
} from "@/server/content-gen/porte-qualite/observation";

export type IssuePorteABlanc =
  | { readonly retenue: false }
  | {
      readonly retenue: true;
      readonly ids: ReadonlyArray<string>;
      readonly message: string;
      /** Retenue de forme seule ? (`null` : non jugée : réglages, sortie illisible…). */
      readonly forme?: AnalyseForme | null;
      /** Empreinte du texte jugé : l'action la relit sous verrou avant d'écrire le marqueur. */
      readonly empreinteJugee?: string;
    };

const MESSAGE_INEXPLOITABLE =
  "Retenue par la porte qualité : sortie du générateur inexploitable (aucun corps lisible), aucune publication possible. Rien n'est approuvé.";

const OUVERT: IssuePorteABlanc = { retenue: false };

/** Porte à blanc pour une fiche : lit le job, n'écrit RIEN. */
export async function porteABlancPourFiche(reviewId: string): Promise<IssuePorteABlanc> {
  // Drapeau éteint : le worker est inerte et publiera.
  if (process.env.CONTENT_PORTE_QUALITE !== "true") return OUVERT;
  try {
    const fiche = await prisma.reviewQueue.findUnique({
      where: { id: reviewId },
      select: {
        job: { select: { id: true, contentType: true, outputJsonRaw: true, inputPayload: true } },
      },
    });
    const job = fiche?.job;
    const sortie = job?.outputJsonRaw;
    if (!job || typeof sortie !== "object" || sortie === null || Array.isArray(sortie)) {
      return OUVERT; // les gardes existantes répondent
    }
    // Article déjà inséré pour ce job : le worker ne rejoue pas la porte sur une relance.
    const article = await prisma.article.findFirst({
      where: { generatedByJobId: job.id },
      select: { id: true },
    });
    if (article) return OUVERT;

    const brut = await readContentGenConfigDirect<unknown>(CLE_CONFIG_PORTE, null);
    if (!reglagesStockesValides(brut)) {
      return {
        retenue: true,
        ids: ["REGLAGES"],
        message:
          "Retenue par la porte qualité : réglages de la porte illisibles, aucune publication possible. Rien n'est approuvé.",
      };
    }
    const entreeJob =
      typeof job.inputPayload === "object" && job.inputPayload !== null
        ? (job.inputPayload as Record<string, unknown>)
        : null;
    const { echecs, inexploitable, forme } = evaluerTexteABlanc({
      contentType: job.contentType,
      sortie: sortie as Record<string, unknown>,
      entreeJob,
      catalogue: getCatalogue(),
      reglages: reglagesDepuisConfig(brut),
      maintenant: new Date(),
      env: process.env,
    });
    if (inexploitable) {
      return { retenue: true, ids: ["SORTIE_INEXPLOITABLE"], message: MESSAGE_INEXPLOITABLE };
    }
    if (echecs.length === 0) return OUVERT;
    return {
      retenue: true,
      ids: echecs.map((e) => e.id),
      message: `${messageRetenue(echecs)} Rien n'est approuvé.`,
      forme: forme ?? null,
      empreinteJugee: empreinteForme(sortie),
    };
  } catch {
    console.warn(JSON.stringify({ event: "porte_a_blanc_erreur", reviewId }));
    return OUVERT;
  }
}
