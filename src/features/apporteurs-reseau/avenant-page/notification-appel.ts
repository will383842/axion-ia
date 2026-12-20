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

/**
 * Gabarit PROPRE à l'avenant d'appel : il porte la copie de l'avenant accepté. Seule une ligne du journal à CE nom
 * compte comme notification : un worker qui ne le connaît pas échoue (aucun « envoyé »), il ne rend jamais le texte
 * d'un autre avenant. Émis sans `gabaritRepli`.
 */
export const GABARIT_NOTIFICATION_APPEL = "apporteur-avenant-appel-enregistre" as const;

/** Préfixe de toutes les clés d'envoi de la notification d'une ligne. */
export function prefixeNotificationAppel(ligneId: string): string {
  return `avenant-appel-notif-${ligneId}-`;
}

/** Clé d'envoi d'une tentative (la première : `1` ; un renvoi : la minute du geste). */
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

/** `emailOutbox` est facultatif : une doublure ou un client réduit qui ne le porte pas ne lit que le journal direct. */
type DbJournal = Pick<typeof prisma, "emailLog"> & Partial<Pick<typeof prisma, "emailOutbox">>;

/** Clé de tâche d'un envoi approuvé depuis la corbeille (`outbox-<id>`, cf. `cleTacheOutbox`). */
const cleTacheCorbeille = (outboxId: string): string => `outbox-${outboxId}`;

/**
 * Les lignes de la corbeille qui portent la notification de CETTE ligne d'avenant : même gabarit, et la clé d'envoi
 * d'origine (`avenant-appel-notif-<id>-…`), que la corbeille garde en `job_id` quand un message y est parqué. Une
 * règle d'envoi « validation » peut en effet retenir ce gabarit ; une fois approuvé, le message part sous la clé
 * `outbox-<id>` et plus sous la clé d'origine.
 */
async function lignesCorbeille(
  ligneId: string,
  db: DbJournal,
): Promise<{ id: string; statut: string }[]> {
  if (typeof db.emailOutbox?.findMany !== "function") return [];
  return db.emailOutbox.findMany({
    where: {
      template: GABARIT_NOTIFICATION_APPEL,
      jobId: { startsWith: prefixeNotificationAppel(ligneId) },
    },
    select: { id: true, statut: true },
    take: 20,
  });
}

/**
 * Le plus ancien envoi RÉUSSI de la notification de cette ligne, ou `null`. Deux chemins, la même preuve : une
 * ligne du journal (`email_logs`) au nom du gabarit, au statut `sent` avec `sent_at` : (1) sous la clé d'envoi de la
 * ligne ; (2) sous la clé `outbox-<id>` d'une ligne de corbeille de CETTE ligne d'avenant, approuvée puis envoyée.
 * L'état de la corbeille seul ne prouve rien : seule la ligne du journal compte.
 */
export async function envoiReussiDansLeJournal(
  ligneId: string,
  db: DbJournal = prisma,
): Promise<Date | null> {
  const direct = await db.emailLog.findFirst({
    where: {
      template: GABARIT_NOTIFICATION_APPEL,
      jobId: { startsWith: prefixeNotificationAppel(ligneId) },
      status: "sent",
      sentAt: { not: null },
    },
    orderBy: { sentAt: "asc" },
    select: { sentAt: true },
  });
  const gares = await lignesCorbeille(ligneId, db);
  const viaCorbeille =
    gares.length === 0
      ? null
      : await db.emailLog.findFirst({
          where: {
            template: GABARIT_NOTIFICATION_APPEL,
            jobId: { in: gares.map((g) => cleTacheCorbeille(g.id)) },
            status: "sent",
            sentAt: { not: null },
          },
          orderBy: { sentAt: "asc" },
          select: { sentAt: true },
        });
  const dates = [direct?.sentAt, viaCorbeille?.sentAt].filter((d): d is Date => d instanceof Date);
  if (dates.length === 0) return null;
  return new Date(Math.min(...dates.map((d) => d.getTime())));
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
  // Parquée en corbeille, pas encore relue ou approuvée mais pas encore partie : en cours (pas de second envoi à faire).
  const gares = await lignesCorbeille(ligneId, db);
  if (gares.some((g) => g.statut === "a_valider" || g.statut === "approuve"))
    return { etat: "en_cours" };
  return lignes.length > 0 || gares.length > 0 ? { etat: "echec" } : { etat: "absente" };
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
