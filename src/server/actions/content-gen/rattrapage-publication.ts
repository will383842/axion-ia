/**
 * Content Generator — rattrapage des fiches approuvées jamais publiées (suite de la PR 3619).
 *
 * Déclenché à la main par un administrateur (bouton avec nombre et confirmation, page « Suivi des
 * publications »). Jamais automatique. La logique et ses garanties d'idempotence sont dans
 * `content-gen/publication/rattrapage-publication.ts`.
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/server/content-gen/shared/activity-log";
import {
  rattraperPublications,
  type BilanRattrapage,
} from "@/server/content-gen/publication/rattrapage-publication";
import { requireAdmin } from "./_auth";

export async function rattraperPublicationsApprouvees(): Promise<BilanRattrapage> {
  const session = await requireAdmin();
  // Réservé aux administrateurs : un éditeur n'a pas à relancer des mises en ligne en lot.
  if (session.role !== "super_admin" && session.role !== "admin") {
    throw new Error("forbidden : réservé aux administrateurs");
  }
  try {
    const bilan = await rattraperPublications(prisma, {
      signaler: (e, id) =>
        Sentry.captureException(e, {
          tags: { area: "content-gen", action: "rattraperPublications.item" },
          extra: { reviewQueueId: id },
        }),
    });
    await logActivity({
      session,
      action: "content-gen.review.rattrapage-publication",
      targetType: "ReviewQueue",
      changes: { ...bilan },
    });
    revalidatePath(
      `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/publications-status`,
    );
    return bilan;
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "rattraperPublications" } });
    throw e;
  }
}
