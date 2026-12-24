/**
 * Content Generator — chargement des retouches avant le « Rattrapage ».
 *
 * Réservé aux administrateurs. L'aperçu n'écrit rien ; « appliquer » remplace le texte en attente
 * (jamais de publication). La logique est dans `content-gen/publication/chargement-retouches.ts`.
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/server/content-gen/shared/activity-log";
import {
  apercevoirRetouches as apercevoir,
  appliquerRetouches as appliquer,
  messageErreurChargement,
  type LectureChargement,
  type PortChargement,
  type ResultatChargement,
} from "@/server/content-gen/publication/chargement-retouches";
import {
  lireArticlesPublies,
  lireAutresPages,
  lireContenusEnFile,
} from "@/server/content-gen/plan-365/controle-doublon-io";
import type { ContenuExistant } from "@/server/content-gen/quality/garde-doublon-sujet";
import { libererIntentionsDeJobsEcartes } from "@/server/content-gen/porte-qualite-contexte-reel-io";
import { requireAdmin } from "./_auth";

async function gardeAdmin() {
  const session = await requireAdmin();
  if (session.role !== "super_admin" && session.role !== "admin") {
    throw new Error("forbidden : réservé aux administrateurs");
  }
  return session;
}

/** Publiés + FAQ/glossaire/guides (lus une fois par appel) + en file hors du job retouché. */
function corpusReel(): {
  corpusDoublons: (exclureJobId: string) => Promise<ReadonlyArray<ContenuExistant>>;
  prechargerCorpus: () => Promise<void>;
} {
  let fixe: Promise<ContenuExistant[]> | null = null;
  const lireFixe = () =>
    (fixe ??= Promise.all([lireArticlesPublies(), lireAutresPages().catch(() => [])]).then(
      ([publies, autres]) => [
        ...publies.map((p) => ({ ...p, source: "publie" as const })),
        ...autres.map((p) => ({ ...p, source: "publie" as const })),
      ],
    ));
  return {
    corpusDoublons: async (exclureJobId) => {
      const enFile = await lireContenusEnFile({ exclureJobId });
      return [...(await lireFixe()), ...enFile.map((p) => ({ ...p, source: "en_file" as const }))];
    },
    prechargerCorpus: async () => {
      await lireFixe();
    },
  };
}

function portReel(): PortChargement {
  const { corpusDoublons, prechargerCorpus } = corpusReel();
  const base = prisma as unknown as LectureChargement & {
    $transaction<T>(fn: (tx: LectureChargement & { $queryRaw: unknown }) => Promise<T>): Promise<T>;
  };
  return {
    reviewQueue: base.reviewQueue,
    article: base.article,
    contentGenJob: base.contentGenJob,
    corpusDoublons,
    prechargerCorpus,
    $transaction: (fn) =>
      prisma.$transaction(
        async (tx) =>
          fn({
            reviewQueue: (tx as unknown as LectureChargement).reviewQueue,
            article: (tx as unknown as LectureChargement).article,
            contentGenJob: (tx as unknown as LectureChargement).contentGenJob,
            corpusDoublons,
            verrouiller: async (id: string) => {
              await tx.$queryRaw`SELECT id FROM review_queue WHERE id = ${id} FOR UPDATE`;
            },
          }),
        // Délai explicite : le corpus « en file » est lu dans la transaction.
        { timeout: 30_000 },
      ),
  };
}

export async function apercevoirRetouches(json: string): Promise<ResultatChargement> {
  try {
    await gardeAdmin();
    return { ok: true, bilan: await apercevoir(portReel(), json) };
  } catch (e) {
    return echec(e, "apercevoirRetouches");
  }
}

function echec(e: unknown, action: string): ResultatChargement {
  const attendue =
    e instanceof SyntaxError ||
    (e instanceof Error && (e.name === "ZodError" || /^(forbidden|unauthorized)/.test(e.message)));
  if (!attendue) Sentry.captureException(e, { tags: { area: "content-gen", action } });
  return { ok: false, erreur: messageErreurChargement(e) };
}

export async function appliquerRetouches(json: string): Promise<ResultatChargement> {
  try {
    const session = await gardeAdmin();
    const bilan = await appliquer(portReel(), json, {
      acteur: session.userId,
      libererSujets: libererIntentionsDeJobsEcartes,
      journal: async (id, action) => {
        try {
          await logActivity({
            session,
            action: "content-gen.review.chargement-retouche",
            targetType: "ReviewQueue",
            targetId: id,
            changes: { action },
          });
        } catch (e) {
          Sentry.captureException(e, { tags: { area: "content-gen", action: "journalRetouche" } });
        }
      },
    });
    revalidatePath(
      `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/publications-status`,
    );
    return { ok: true, bilan };
  } catch (e) {
    return echec(e, "appliquerRetouches");
  }
}
