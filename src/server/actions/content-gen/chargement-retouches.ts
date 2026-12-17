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
  type BilanChargement,
  type LectureChargement,
  type PortChargement,
} from "@/server/content-gen/publication/chargement-retouches";
import { requireAdmin } from "./_auth";

async function gardeAdmin() {
  const session = await requireAdmin();
  if (session.role !== "super_admin" && session.role !== "admin") {
    throw new Error("forbidden : réservé aux administrateurs");
  }
  return session;
}

function portReel(): PortChargement {
  const base = prisma as unknown as LectureChargement & {
    $transaction<T>(fn: (tx: LectureChargement & { $queryRaw: unknown }) => Promise<T>): Promise<T>;
  };
  return {
    reviewQueue: base.reviewQueue,
    article: base.article,
    contentGenJob: base.contentGenJob,
    $transaction: (fn) =>
      prisma.$transaction(async (tx) =>
        fn({
          reviewQueue: (tx as unknown as LectureChargement).reviewQueue,
          article: (tx as unknown as LectureChargement).article,
          contentGenJob: (tx as unknown as LectureChargement).contentGenJob,
          verrouiller: async (id: string) => {
            await tx.$queryRaw`SELECT id FROM review_queue WHERE id = ${id} FOR UPDATE`;
          },
        }),
      ),
  };
}

export async function apercevoirRetouches(json: string): Promise<BilanChargement> {
  await gardeAdmin();
  return apercevoir(portReel(), json);
}

export async function appliquerRetouches(json: string): Promise<BilanChargement> {
  const session = await gardeAdmin();
  try {
    const bilan = await appliquer(portReel(), json, {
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
    return bilan;
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "appliquerRetouches" } });
    throw e;
  }
}
