/**
 * Journal des envois — écriture (audit du 2026-08-16).
 *
 * ## Le défaut que ce module corrige
 *
 * `EmailLogStatus` porte trois valeurs — `pending`, `sent`, `failed` — et
 * `pending` n'était **jamais écrit**. Le worker créait la ligne à l'issue de la
 * tentative, donc un job enfilé mais jamais consommé — worker mort, Redis
 * coupé, relais SMTP refusant l'authentification au point de bloquer la file —
 * ne laissait **aucune trace**.
 *
 * Conséquence exacte : la page « E-mails envoyés » affichait « 0 échec », ce
 * qui est rigoureusement indistinguable de « aucun e-mail à envoyer ». Le
 * tableau de bord ne pouvait pas voir la panne qu'il existe pour montrer.
 *
 * La ligne est donc posée à L'ENFILAGE — avant la mise en file, pour que le worker la
 * trouve toujours (V1-C-11) —, et le worker la CLÔT. Une ligne restée
 * `pending` au-delà de quelques minutes est le signal d'une chaîne rompue —
 * c'est ce que `health.ts` surveille.
 *
 * ## Fail-soft, sans exception
 *
 * Aucune fonction de ce module ne lève. Une panne d'écriture du journal ne doit
 * jamais empêcher un e-mail de partir, ni transformer un envoi réussi en retry
 * (ce qui enverrait l'e-mail deux fois). On journalise l'échec de journalisation
 * en console, et on continue.
 */

import { MOTIF_CONSTAT_TACHE_ABSENTE } from "@/server/email/outbox-en-cours";
import { prisma } from "@/lib/prisma";
import { redactEmailValue, sansAdresse } from "@/server/queue/lib/sanitize-job-data";
import { EmailLogStatus } from "../../../prisma/generated/client";

import type { Locale } from "../../../prisma/generated/client";

function estStub(): boolean {
  return process.env["DATABASE_URL"]?.includes("stub.invalid") === true;
}

export interface EntreeJournal {
  template: string;
  recipient: string;
  locale: Locale;
  marketing: boolean;
  jobId?: string | undefined;
  entityType?: string | undefined;
  entityId?: string | undefined;
  /**
   * Échéance d'envoi — `maintenant + delayMs`. Posée par `enqueueEmail`, qui
   * est le seul endroit où le délai est connu.
   *
   * 🔑 Elle existe pour que `verifierSanteEmails()` puisse distinguer « en
   * attente parce que la file est morte » de « en attente parce que ce n'est
   * pas encore l'heure ». Les deux états rendaient la MÊME ligne `pending`
   * ancienne, et la surveillance les confondait (cf. `health.ts`).
   */
  dueAt?: Date | undefined;
}

/**
 * Pose la ligne `pending` au moment de l'enfilage — AVANT la mise en file (V1-C-11).
 *
 * ⚠️ Garde anti-doublon sur `jobId`. `enqueueEmail` passe un `jobId` stable
 * pour toute la chaîne Qualiopi (`qualiopi-convocation-{id}-{date}`), et BullMQ
 * IGNORE un `add()` portant un jobId déjà connu — c'est le mécanisme
 * d'idempotence. Sans cette garde, chaque passage de cron déposerait une ligne
 * `pending` fantôme pour un job qui n'a jamais été réenfilé, et la surveillance
 * de `health.ts` crierait sur son propre bruit.
 *
 * 🔴 V1-C-11 — la garde « lire puis créer » n'était pas atomique : deux enfilages
 * concurrents du même jobId (deux passages qui se chevauchent) posaient chacun leur
 * ligne. La lecture et l'écriture se font désormais sous un verrou transactionnel
 * propre à ce jobId — sans toucher au schéma (`jobId` n'est pas unique en base, et ne
 * peut pas l'être : une ligne par tentative). La course avec le worker, elle, est
 * fermée par l'ordre : la ligne est écrite avant que le job n'existe.
 *
 * Le verrou ne sert qu'aux clés données par l'appelant (`cleAppelant`). Un identifiant
 * fabriqué par `enqueueEmail` (`email-<uuid>`) ne peut entrer en concurrence avec
 * personne : sa ligne est créée directement, sans transaction ni lecture.
 *
 * @returns l'`id` de la ligne si CET appel l'a posée ; `null` si elle existait déjà, au
 *          build, ou si la base a refusé (fail-soft). `enqueueEmail` s'en sert pour ne
 *          refermer, sur une file injoignable, que la ligne qu'il a lui-même posée.
 */
/** Préfixe des clés des relances de campagne formateur (`cleRelance`, registre CAMP-3). */
export const PREFIXE_RELANCE_FORMATEUR = "fi-";

/** Préfixe de la tâche d'un envoi approuvé depuis la corbeille (`cleTacheOutbox`, OUT-1). */
const PREFIXE_TACHE_OUTBOX = "outbox-";

/**
 * Motif d'une ligne close par `marquerEchecMiseEnFile` : la file était injoignable, aucun
 * job n'existe. C'est la SEULE ligne « échec » qu'un réenfilage peut remettre « en
 * attente » (relecture de la PR #1550) : une ligne close « échec » par le worker (relais en
 * panne après ses tentatives) garde son statut et son erreur, qui disent vrai.
 */
export const MOTIF_MISE_EN_FILE = "Mise en file impossible : l'e-mail n'est pas parti.";

export async function journaliserEnAttente(
  entree: EntreeJournal & { cleAppelant?: boolean | undefined },
): Promise<string | null> {
  if (estStub()) return null;
  const donnees = {
    template: entree.template,
    recipient: entree.recipient,
    locale: entree.locale,
    marketing: entree.marketing,
    attempts: 0,
    status: EmailLogStatus.pending,
    ...(entree.entityType ? { entityType: entree.entityType } : {}),
    ...(entree.entityId ? { entityId: entree.entityId } : {}),
    ...(entree.jobId ? { jobId: entree.jobId } : {}),
    ...(entree.dueAt ? { dueAt: entree.dueAt } : {}),
  };
  try {
    const jobId = entree.jobId;
    if (jobId === undefined || entree.cleAppelant !== true) {
      const posee = await prisma.emailLog.create({ data: donnees, select: { id: true } });
      return posee.id;
    }
    return await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`email_log:${jobId}`}))`;
      // OUT-1 — envoi approuvé depuis la corbeille (`outbox-<id>`) : la ligne la PLUS RÉCENTE
      // tranche. `pending` : c'est elle (tentative en vol). `failed` / `cancelled` : une
      // ré-approbation la rouvre (même `id`), sinon la tentative n'aurait aucune ligne `pending`
      // et le balayage la croirait abandonnée. `sent` / `bounced` : déjà parti, rien à poser.
      if (jobId.startsWith(PREFIXE_TACHE_OUTBOX)) {
        const derniere = await tx.emailLog.findFirst({
          where: { jobId },
          orderBy: { createdAt: "desc" },
          select: { id: true, status: true },
        });
        if (derniere) {
          if (derniere.status === EmailLogStatus.pending) {
            // Ré-approbation d'une ligne que le balayage avait notée « tâche introuvable » : le
            // repère est effacé, la règle des deux constats repart de zéro.
            await tx.emailLog.updateMany({
              where: { id: derniere.id, error: MOTIF_CONSTAT_TACHE_ABSENTE },
              data: { error: null },
            });
            return derniere.id;
          }
          if (
            derniere.status === EmailLogStatus.failed ||
            derniere.status === EmailLogStatus.cancelled
          ) {
            const rouverte = await tx.emailLog.updateMany({
              where: {
                id: derniere.id,
                status: { in: [EmailLogStatus.failed, EmailLogStatus.cancelled] },
              },
              data: {
                status: EmailLogStatus.pending,
                attempts: 0,
                error: null,
                failedAt: null,
              },
            });
            return rouverte.count === 1 ? derniere.id : null;
          }
          return null;
        }
        const neuve = await tx.emailLog.create({ data: donnees, select: { id: true } });
        return neuve.id;
      }
      const existante = await tx.emailLog.findFirst({
        where: { jobId },
        select: { id: true, status: true, error: true },
      });
      // Vérification n° 2 (V2P4) — une relance de campagne formateur (`fi-…`) dont la mise
      // en file avait ÉCHOUÉ (file injoignable : ligne close « échec ») est réenfilée sous
      // la même clé : sa ligne redevient « en attente » et c'est elle que le worker clora.
      // Sans cela, le journal disait « échec » d'un e-mail en file, et le passage suivant
      // le croyait à retenter. Les autres clés (clients, apporteurs) gardent la règle
      // d'avant : rien n'est reposé.
      //
      // 🔴 Relecture de la PR #1550 — seulement une ligne close par un échec de MISE EN
      // FILE (`MOTIF_MISE_EN_FILE`). Une ligne en échec chez le worker (relais en panne)
      // garde la règle d'avant : son erreur reste au journal, et le worker du nouvel essai
      // la clôt (`cloturerJournal`). La remettre « en attente » effaçait la panne, et si le
      // job échoué était resté dans Redis, la ligne ne se fermait plus jamais.
      if (
        existante &&
        existante.status === EmailLogStatus.failed &&
        existante.error === MOTIF_MISE_EN_FILE &&
        jobId.startsWith(PREFIXE_RELANCE_FORMATEUR)
      ) {
        const remise = await tx.emailLog.updateMany({
          where: { id: existante.id, status: EmailLogStatus.failed, error: MOTIF_MISE_EN_FILE },
          data: {
            status: EmailLogStatus.pending,
            attempts: 0,
            error: null,
            ...(entree.dueAt ? { dueAt: entree.dueAt } : {}),
          },
        });
        return remise.count === 1 ? existante.id : null;
      }
      if (existante) return null;
      const posee = await tx.emailLog.create({ data: donnees, select: { id: true } });
      return posee.id;
    });
  } catch (e) {
    console.error(
      `[email-log] écriture « en attente » impossible (${entree.template} → ${redactEmailValue(entree.recipient)}) :`,
      sansAdresse(e instanceof Error ? e.message : String(e)),
    );
    return null;
  }
}

/**
 * Referme en ÉCHEC la ligne « en attente » qu'un enfilage vient de poser, quand la mise
 * en file a échoué (Redis injoignable) : aucun job n'existe, aucun worker ne la clora.
 *
 * 🔴 Relecture de la PR #1537, point bloquant 1. Cette ligne était close « annulé ». Or
 * `dejaTente` et les lecteurs des campagnes (`relances-missions.ts`, `passer-campagnes.ts`)
 * ne mettent de côté que `failed` : une ligne « annulé » comptait comme une relance déjà
 * tentée, et la relance portant cette clé ne repartait JAMAIS. `failed` est la sémantique
 * « échec définitif, retentable » que ces lecteurs connaissent déjà : le passage suivant
 * retente, et le worker de ce nouvel essai clôt cette même ligne (`cloturerJournal`).
 *
 * ⚠️ Visée par son `id`, jamais par le seul `jobId` : un autre enfilage de la même clé a
 * peut-être un job vivant, et sa ligne n'est pas à nous. La garde `status: pending` évite
 * de réécrire une ligne déjà close entre-temps.
 *
 * Fail-soft comme le reste du module.
 *
 * @returns le nombre de lignes refermées (0 ou 1).
 */
export async function marquerEchecMiseEnFile(id: string, motif: string): Promise<number> {
  if (estStub()) return 0;
  try {
    const r = await prisma.emailLog.updateMany({
      where: { id, status: EmailLogStatus.pending },
      data: { status: EmailLogStatus.failed, error: motif, failedAt: new Date() },
    });
    return r.count;
  } catch (e) {
    console.error(
      `[email-log] cloture « échec » impossible (${id}) :`,
      sansAdresse(e instanceof Error ? e.message : String(e)),
    );
    return 0;
  }
}

/**
 * Referme une ligne « en attente » dont le job a été RETIRÉ de la file.
 *
 * 🔴 Le trou que ce module fermait à moitié. `journaliserEnAttente()` pose la
 * ligne à l'enfilage, le worker la clôt à l'exécution — mais un job ANNULÉ
 * n'est jamais exécuté. Sa ligne restait donc `pending` pour toujours : plus
 * aucun code ne pouvait la clore, puisque le job n'existait plus. Son échéance
 * passée, elle se présentait comme un envoi bloqué (mesuré : 2 lignes en
 * production le 2026-09-09).
 *
 * ⚠️ La garde `status: pending` n'est pas une précaution de style. `remove()`
 * rend 0 aussi bien pour « job déjà retiré » que pour « job déjà PARTI » : sans
 * elle, on réécrirait en « annulé » un e-mail réellement envoyé — on
 * détruirait la preuve d'un envoi, sur un journal qui sert d'abord à ça.
 *
 * Fail-soft comme le reste du module : une panne d'écriture du journal ne doit
 * jamais faire échouer l'annulation elle-même.
 *
 * @returns le nombre de lignes refermées (0 si le job était déjà clos).
 */
export async function marquerAnnule(jobId: string, motif: string): Promise<number> {
  if (estStub()) return 0;
  try {
    const r = await prisma.emailLog.updateMany({
      where: { jobId, status: EmailLogStatus.pending },
      data: { status: EmailLogStatus.cancelled, error: motif },
    });
    return r.count;
  } catch (e) {
    console.error(
      `[email-log] cloture « annule » impossible (${jobId}) :`,
      sansAdresse(e instanceof Error ? e.message : String(e)),
    );
    return 0;
  }
}

/**
 * Tentative ratée NON définitive (lot 2) : la ligne reste « en attente », on y
 * note la tentative et le motif. Le statut « échec » est réservé au dernier
 * essai — `cloturerJournal`.
 */
export async function noterTentativeEchouee(
  tentative: EntreeJournal & { attempts: number; error: string },
): Promise<void> {
  if (estStub()) return;
  if (tentative.jobId === undefined) return;
  try {
    await prisma.emailLog.updateMany({
      where: { jobId: tentative.jobId, status: EmailLogStatus.pending },
      data: { attempts: tentative.attempts, error: tentative.error },
    });
  } catch (e) {
    console.error(
      `[email-log] tentative ratée non consignée (${tentative.template} → ${redactEmailValue(tentative.recipient)}) :`,
      sansAdresse(e instanceof Error ? e.message : String(e)),
    );
  }
}

/**
 * W1-S6 — envoi d'issue INCONNUE : la ligne reste (ou redevient) « en attente » avec son motif, et
 * elle est CRÉÉE si aucune n'existe — sans trace, les tâches planifiées renverraient l'e-mail.
 */
export async function noterIssueInconnue(
  issue: EntreeJournal & { attempts: number; error: string },
): Promise<void> {
  if (estStub()) return;
  const donnees = {
    status: EmailLogStatus.pending,
    attempts: issue.attempts,
    error: issue.error,
    failedAt: null,
    // L'heure de l'INCIDENT : l'alerte en tire sa date et sa fenêtre de 7 jours. Rien ne relance
    // un envoi d'après l'échéance d'une ligne à issue inconnue.
    dueAt: new Date(),
  };
  try {
    if (issue.jobId !== undefined) {
      const maj = await prisma.emailLog.updateMany({
        where: { jobId: issue.jobId, status: { not: EmailLogStatus.sent } },
        data: donnees,
      });
      if (maj.count > 0) return;
    }
    await prisma.emailLog.create({
      data: {
        template: issue.template,
        recipient: issue.recipient,
        locale: issue.locale,
        marketing: issue.marketing,
        ...donnees,
        ...(issue.entityType ? { entityType: issue.entityType } : {}),
        ...(issue.entityId ? { entityId: issue.entityId } : {}),
        ...(issue.jobId ? { jobId: issue.jobId } : {}),
      },
    });
  } catch (e) {
    console.error(
      `[email-log] issue inconnue non consignée (${issue.template} → ${redactEmailValue(issue.recipient)}) :`,
      sansAdresse(e instanceof Error ? e.message : String(e)),
    );
  }
}

export interface ClotureJournal extends EntreeJournal {
  attempts: number;
  status: typeof EmailLogStatus.sent | typeof EmailLogStatus.failed;
  providerMessageId?: string | undefined;
  error?: string | undefined;
  sentAt?: Date | undefined;
  failedAt?: Date | undefined;
}

/**
 * Clôt la ligne d'un envoi : `pending` → `sent` / `failed`.
 *
 * Si aucune ligne en attente ne correspond, on en CRÉE une. Trois cas réels le
 * justifient, et ils sont tous normaux :
 *   - une nouvelle tentative (la ligne de la tentative précédente est déjà
 *     close) → on conserve ainsi une ligne par tentative, comme avant ;
 *   - une ligne « en attente » que la base a refusé d'écrire à l'enfilage (fail-soft).
 *     La course entre l'enfilage et un worker très rapide n'en est plus un : la ligne
 *     est écrite AVANT la mise en file (V1-C-11) ;
 *   - les jobs enfilés AVANT ce correctif, qui n'ont pas de ligne `pending`.
 */
export async function cloturerJournal(cloture: ClotureJournal): Promise<void> {
  if (estStub()) return;

  const donnees = {
    attempts: cloture.attempts,
    status: cloture.status,
    ...(cloture.providerMessageId ? { providerMessageId: cloture.providerMessageId } : {}),
    ...(cloture.error ? { error: cloture.error } : {}),
    ...(cloture.sentAt ? { sentAt: cloture.sentAt } : {}),
    ...(cloture.failedAt ? { failedAt: cloture.failedAt } : {}),
  };

  try {
    if (cloture.jobId !== undefined) {
      // Lot 2 : on clôt la ligne du job quel que soit son état intermédiaire
      // (« en attente » avec tentatives comptées), jamais une ligne déjà
      // « envoyé » — un succès ne se réécrit pas.
      const maj = await prisma.emailLog.updateMany({
        where: { jobId: cloture.jobId, status: { not: EmailLogStatus.sent } },
        data: donnees,
      });
      if (maj.count > 0) return;
    }
    await prisma.emailLog.create({
      data: {
        template: cloture.template,
        recipient: cloture.recipient,
        locale: cloture.locale,
        marketing: cloture.marketing,
        ...donnees,
        ...(cloture.entityType ? { entityType: cloture.entityType } : {}),
        ...(cloture.entityId ? { entityId: cloture.entityId } : {}),
        ...(cloture.jobId ? { jobId: cloture.jobId } : {}),
      },
    });
  } catch (e) {
    console.error(
      `[email-log] clôture impossible (${cloture.template} → ${redactEmailValue(cloture.recipient)}) :`,
      sansAdresse(e instanceof Error ? e.message : String(e)),
    );
  }
}

/**
 * OUT-1 — dernière ligne du journal d'une tâche (la plus récente par `createdAt`).
 *
 * PAS fail-soft, à dessein : une panne de lecture LÈVE. L'appelant (sonde d'envoi, balayage) la
 * traite comme « file injoignable » et n'écrit rien, au lieu de croire qu'aucun envoi n'a eu lieu.
 */
export async function lireDernierJournal(
  jobId: string,
): Promise<{ id: string; status: string; error: string | null } | null> {
  const ligne = await prisma.emailLog.findFirst({
    where: { jobId },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true, error: true },
  });
  return ligne;
}
