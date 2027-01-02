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
import {
  citationPrix,
  evaluerTexteABlanc,
  messageRetenue,
} from "@/server/content-gen/porte-qualite/a-blanc";
import {
  CLE_CONFIG_PORTE,
  reglagesDepuisConfig,
  reglagesStockesValides,
} from "@/server/content-gen/porte-qualite/observation";

export type IssuePorteABlanc =
  | {
      readonly retenue: false;
      /** Défauts de forme notés (« À améliorer (non bloquant) : … ») : ne retiennent jamais. */
      readonly notesForme?: ReadonlyArray<string>;
      /** La porte n'a pas pu être lue : ouvert (le worker reste fermé), mais l'écran doit le dire. */
      readonly illisible?: true;
    }
  | {
      /** Retenue = FOND seulement (décision unique, C50) : la forme ne retient jamais. */
      readonly retenue: true;
      readonly ids: ReadonlyArray<string>;
      readonly message: string;
      /** Détail pour l'affichage (liste « Points à vérifier »). */
      readonly echecs?: ReadonlyArray<{ readonly id: string; readonly raison: string }>;
      readonly prix?: ReadonlyArray<{
        readonly phrase: string;
        readonly montants: ReadonlyArray<string>;
      }>;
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
    return juger(job, sortie as Record<string, unknown>, brut);
  } catch {
    console.warn(JSON.stringify({ event: "porte_a_blanc_erreur", reviewId }));
    return { retenue: false, illisible: true };
  }
}

function juger(
  job: { contentType: string; inputPayload: unknown },
  sortie: Record<string, unknown>,
  brut: unknown,
): IssuePorteABlanc {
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
  const {
    echecs,
    inexploitable,
    notesForme,
    prix = [],
  } = evaluerTexteABlanc({
    contentType: job.contentType,
    sortie,
    entreeJob,
    catalogue: getCatalogue(),
    reglages: reglagesDepuisConfig(brut),
    maintenant: new Date(),
    env: process.env,
    relectureHumaine: true,
  });
  if (inexploitable) {
    return { retenue: true, ids: ["SORTIE_INEXPLOITABLE"], message: MESSAGE_INEXPLOITABLE };
  }
  if (echecs.length === 0) {
    return notesForme && notesForme.length > 0 ? { retenue: false, notesForme } : OUVERT;
  }
  return {
    retenue: true,
    ids: echecs.map((e) => e.id),
    message: `${messageRetenue(echecs)}${citationPrix(prix)} Rien n'est approuvé.`,
    echecs,
    ...(prix.length > 0 ? { prix } : {}),
  };
}

/** La porte à blanc pour toute une liste : réglages et articles lus UNE fois. Clé : `reviewId`. */
export async function porteABlancDesJobs(
  fiches: ReadonlyArray<{
    reviewId: string;
    jobId: string;
    contentType: string;
    inputPayload: unknown;
    outputJsonRaw: unknown;
  }>,
): Promise<Map<string, IssuePorteABlanc>> {
  const issues = new Map<string, IssuePorteABlanc>();
  if (process.env.CONTENT_PORTE_QUALITE !== "true") return issues;
  const articles = await prisma.article.findMany({
    where: { generatedByJobId: { in: fiches.map((f) => f.jobId) } },
    select: { generatedByJobId: true },
  });
  const publies = new Set(articles.map((a) => a.generatedByJobId));
  const brut = await readContentGenConfigDirect<unknown>(CLE_CONFIG_PORTE, null);
  for (const f of fiches) {
    const sortie = f.outputJsonRaw;
    if (publies.has(f.jobId) || typeof sortie !== "object" || !sortie || Array.isArray(sortie)) {
      continue;
    }
    try {
      issues.set(f.reviewId, juger(f, sortie as Record<string, unknown>, brut));
    } catch {
      issues.set(f.reviewId, { retenue: false, illisible: true });
    }
  }
  return issues;
}
