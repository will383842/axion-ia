// ⚠️ Atteint par le WORKER (passage quotidien, tsx hors Next) : aucun `server-only` ici.

import { prisma } from "@/lib/prisma";
import { estAdresseDuDomaineDEnvoi } from "@/server/email/domaine-d-envoi";
import { lireRebondDur } from "@/server/email/verdict-envoi";

/**
 * L'adresse a-t-elle un rebond DUR, quel que soit l'envoi qui l'a relevé (ligne `rebond-consigne`
 * sans entité comprise) ? Même lecture que l'envoi des e-mails. Peut lever.
 */
export async function adresseEnRebondDur(email: string): Promise<boolean> {
  return (await lireRebondDur(email)) !== null;
}

/**
 * Le même contrôle pour un LOT d'adresses, en une seule requête. Rend les adresses en rebond dur,
 * en minuscules. Peut lever.
 */
export async function lireAdressesEnRebondDur(emails: readonly string[]): Promise<Set<string>> {
  const adresses = emails.filter((e) => !estAdresseDuDomaineDEnvoi(e));
  if (adresses.length === 0) return new Set();
  // `recipient` est en citext : l'égalité est insensible à la casse.
  const rebonds = await prisma.emailLog.findMany({
    where: { recipient: { in: adresses }, status: "bounced", bounceType: "hard" },
    select: { recipient: true },
  });
  return new Set(rebonds.map((r) => r.recipient.toLowerCase()));
}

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
