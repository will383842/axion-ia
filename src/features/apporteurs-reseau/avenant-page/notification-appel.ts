/**
 * Avenant « option d'appel » — la NOTIFICATION qui le fait prendre effet (article 15.1).
 *
 * L'avenant ne prend effet qu'à l'envoi RÉUSSI de l'e-mail « Votre acceptation est enregistrée », qui contient
 * la copie de l'avenant accepté. « Réussi » se lit dans le journal des e-mails (`email_logs`), jamais dans la
 * file : une ligne au nom du gabarit, à une clé d'envoi de CETTE ligne d'avenant (`avenant-appel-notif-<id>-…`),
 * au statut `sent` avec `sent_at`. Le worker n'écrit ce statut qu'après l'acceptation du message par le relais
 * (`email-worker.ts`, après `sendEmail`). Une mise en file, une ligne `pending`, `failed` ou `bounced` ne
 * prouvent rien : pas d'effet.
 *
 * La date retenue est le PLUS ANCIEN `sent_at` de ces lignes. Elle est recopiée UNE SEULE FOIS dans la preuve
 * (`preuve.notifieAt`) par `constaterNotificationAppel` ; une valeur déjà posée n'est jamais réécrite.
 *
 * ⚠️ Aucun `server-only` : lu par le worker (réception d'une demande) comme par la console.
 */

import { prisma } from "@/lib/prisma";

/** Gabarit EXISTANT réutilisé (aucun nom nouveau : un worker plus ancien le connaît déjà). */
export const GABARIT_NOTIFICATION_APPEL = "apporteur-avenant-enregistre" as const;

/** Variante du gabarit qui rend le texte de l'avenant d'appel (champ `avenant` de la charge). */
export const VARIANTE_NOTIFICATION_APPEL = "option-appel-v1" as const;

/** Préfixe de toutes les clés d'envoi de la notification d'une ligne. */
export function prefixeNotificationAppel(ligneId: string): string {
  return `avenant-appel-notif-${ligneId}-`;
}

/** Clé d'envoi d'une tentative (la première : `1` ; un renvoi : l'heure du geste). */
export function cleNotificationAppel(ligneId: string, tentative: string): string {
  return `${prefixeNotificationAppel(ligneId)}${tentative}`;
}

/** `preuve.notifieAt` lu (ISO valide), sinon `null`. */
export function lireNotifieAt(preuve: unknown): Date | null {
  if (typeof preuve !== "object" || preuve === null || Array.isArray(preuve)) return null;
  if (!Object.hasOwn(preuve, "notifieAt")) return null;
  const v = (preuve as { notifieAt?: unknown }).notifieAt;
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isFinite(d.getTime()) ? d : null;
}

type DbJournal = Pick<typeof prisma, "emailLog">;

/** Le plus ancien envoi RÉUSSI de la notification de cette ligne, ou `null`. */
export async function envoiReussiDansLeJournal(
  ligneId: string,
  db: DbJournal = prisma,
): Promise<Date | null> {
  const l = await db.emailLog.findFirst({
    where: {
      template: GABARIT_NOTIFICATION_APPEL,
      jobId: { startsWith: prefixeNotificationAppel(ligneId) },
      status: "sent",
      sentAt: { not: null },
    },
    orderBy: { sentAt: "asc" },
    select: { sentAt: true },
  });
  return l?.sentAt ?? null;
}

export type EtatNotificationAppel =
  | { etat: "notifiee"; notifieAt: Date }
  | { etat: "en_cours" }
  | { etat: "echec" }
  | { etat: "absente" };

/**
 * L'état de la notification pour la console : notifiée (date), en cours (ligne `pending`), en échec (ligne
 * `failed` ou `bounced` sans aucun envoi réussi), ou absente (rien n'a été mis en file).
 */
export async function etatNotificationAppel(
  ligneId: string,
  preuve: unknown,
  db: DbJournal = prisma,
): Promise<EtatNotificationAppel> {
  const posee = lireNotifieAt(preuve);
  if (posee) return { etat: "notifiee", notifieAt: posee };
  const reussi = await envoiReussiDansLeJournal(ligneId, db);
  if (reussi) return { etat: "notifiee", notifieAt: reussi };
  const lignes = await db.emailLog.findMany({
    where: {
      template: GABARIT_NOTIFICATION_APPEL,
      jobId: { startsWith: prefixeNotificationAppel(ligneId) },
    },
    select: { status: true },
    take: 20,
  });
  if (lignes.some((l) => l.status === "pending")) return { etat: "en_cours" };
  return lignes.length > 0 ? { etat: "echec" } : { etat: "absente" };
}

/**
 * Recopie dans la preuve la date du premier envoi réussi, UNE SEULE FOIS (condition SQL : la clé n'existe pas
 * encore). Rend la date en vigueur (posée avant ou maintenant), ou `null` si aucun envoi n'a réussi.
 */
export async function constaterNotificationAppel(ligneId: string): Promise<Date | null> {
  const l = await prisma.teamPageAvenant.findUnique({
    where: { id: ligneId },
    select: { preuve: true, statut: true },
  });
  if (!l) return null;
  const posee = lireNotifieAt(l.preuve);
  if (posee) return posee;
  const reussi = await envoiReussiDansLeJournal(ligneId);
  if (!reussi) return null;
  await prisma.$executeRaw`
    UPDATE "team_page_avenants"
       SET "preuve" = jsonb_set("preuve"::jsonb, '{notifieAt}', to_jsonb(${reussi.toISOString()}::text), true),
           "maj_at" = now()
     WHERE "id" = ${ligneId}::uuid
       AND "preuve" IS NOT NULL
       AND NOT ("preuve"::jsonb ? 'notifieAt')`;
  // Relu : une écriture concurrente a pu poser la même date (même source, même valeur).
  const relue = await prisma.teamPageAvenant.findUnique({
    where: { id: ligneId },
    select: { preuve: true },
  });
  return lireNotifieAt(relue?.preuve) ?? reussi;
}
