// ⚠️ Atteint par le WORKER (passage quotidien, tsx hors Next) : aucun `server-only` ici.

import { prisma } from "@/lib/prisma";

/** Présentations dont l'e-mail de prise de contact a rebondi en erreur DÉFINITIVE (adresse morte). */
export async function idsPriseDeContactRebondie(ids: readonly string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rebonds = await prisma.emailLog.findMany({
    where: {
      template: "entreprise-prise-de-contact-apporteur",
      entityType: "PresentationEntreprise",
      entityId: { in: [...ids] },
      bounceType: "hard",
    },
    select: { entityId: true },
  });
  return new Set(rebonds.map((r) => r.entityId).filter((x): x is string => !!x));
}

/**
 * Présentations dont l'e-mail de prise de contact est RÉELLEMENT parti (`sent`) au plus tard à
 * `avant`, sans rebond définitif. `contactEnvoyeAt` est posé avant l'envoi : il ne le prouve pas.
 */
export async function idsPriseDeContactPartie(
  ids: readonly string[],
  avant: Date,
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const partis = await prisma.emailLog.findMany({
    where: {
      template: "entreprise-prise-de-contact-apporteur",
      entityType: "PresentationEntreprise",
      entityId: { in: [...ids] },
      status: "sent",
      sentAt: { lte: avant },
      OR: [{ bounceType: null }, { bounceType: { not: "hard" } }],
    },
    select: { entityId: true },
  });
  return new Set(partis.map((r) => r.entityId).filter((x): x is string => !!x));
}
