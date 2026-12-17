/**
 * Content Generator — chargement des retouches avant le « Rattrapage ».
 *
 * Réservé aux administrateurs. L'aperçu n'écrit rien ; « appliquer » remplace le texte en attente
 * (jamais de publication). La logique est dans `content-gen/publication/chargement-retouches.ts`.
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/server/content-gen/shared/activity-log";
import {
  apercevoirRetouches as apercevoir,
  appliquerRetouches as appliquer,
  type BilanChargement,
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

export async function apercevoirRetouches(json: string): Promise<BilanChargement> {
  await gardeAdmin();
  return apercevoir(prisma as unknown as PortChargement, json);
}

export async function appliquerRetouches(json: string): Promise<BilanChargement> {
  const session = await gardeAdmin();
  try {
    return await appliquer(prisma as unknown as PortChargement, json, {
      journal: (id, action) =>
        logActivity({
          session,
          action: "content-gen.review.chargement-retouche",
          targetType: "ReviewQueue",
          targetId: id,
          changes: { action },
        }),
    });
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "appliquerRetouches" } });
    throw e;
  }
}
