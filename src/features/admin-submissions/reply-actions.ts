// Reply Server Actions admin (Sprint Notif Infra 2026-05-26 / Chantier 5).
//
// Permet à l'admin (super_admin / admin / editor) de :
//  - répondre à une Submission depuis l'admin → SubmissionReply created
//    + email enqueued via worker dédié
//  - archiver / désarchiver (single + bulk)
//  - marquer needsAttention=true/false (toggle inbox)
//  - retry une reply failed (jamais bounced)
//  - renvoyer une réponse (nouvelle ligne), éventuellement à une autre adresse (lot L4c)
//
// Pattern hérité de `admin-submissions/actions.ts` :
//  - requireAdminWriteSession() (RBAC strict)
//  - Zod schema strict
//  - Prisma transaction si update Submission + create SubmissionReply
//  - revalidatePath(/contacts/messages + /contacts/messages/[id])
//  - Sentry.captureException sur catch (audit trail)

"use server";

import { z } from "zod";
import { revalidatePath, updateTag } from "next/cache";
import { INBOX_COUNTS_TAG } from "@/features/admin-inbox/cache-tags";
import * as Sentry from "@sentry/nextjs";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { adminPath } from "@/lib/admin-path";
import { renderEmailTemplate } from "@/lib/email/templates";
import { enqueueEmail } from "@/server/queue/queues";
import { createHash } from "node:crypto";
import { decryptPii, encryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import { estIssueInconnue } from "@/lib/email/reponse-manuelle-etat";
import { jetonOpposition } from "@/server/email/opposition-jeton";
import { refusPreVol } from "./pre-vol-reponse";
import { delaiRenvoiAtteint } from "./libelles-renvoi";
import { peutClasserMessage } from "./roles-gestes";
import { peutOuvrirRubriqueApporteurs } from "@/server/auth/habilitations";
import { appliquerTransition, marquerPretASigner, type ResultatPretASigner } from "./transitions";
import { refusSiDossierOuvert } from "@/features/admin-rendezvous/dossier-ouvert";
import { estApporteur } from "@/lib/commercial-application/est-apporteur";
import { marquerReponseEnvoyeeALaMain } from "@/server/email/marquer-reponse-envoyee";
import { enregistrerOppositionPourAdresse } from "@/server/email/opposition";
import { garderSuppressionCandidat } from "./garde-suppression-candidat";
import { masquerSecretsEmail } from "@/lib/email/masquer-secrets";
import { rendreLiensOuvrables } from "@/lib/email/apercu-lecteur";
import { analyserCorps, corpsEstVide, type CorpsReponse } from "@/lib/email/corps-reponse";
import { annulerRelancesLeadApporteur } from "@/features/commercial-application/relances-lead-apporteur";

/** Ce que l'action touche : des fiches, ou une réponse (on remonte à sa fiche). */
type CibleGeste = { fiches: ReadonlyArray<string> } | { reponse: string };

async function requireAdminWriteSession(cible: CibleGeste) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("unauthorized");
  const role = (session.user as { role?: string }).role;
  if (!peutClasserMessage(role)) {
    throw new Error("forbidden");
  }
  // Un candidat apporteur suit le droit de la rubrique, pour les gestes comme pour la lecture.
  // Un lot qui en contient un seul est refusé en entier. Lecture faite pour les rôles fermés seulement.
  if (!peutOuvrirRubriqueApporteurs(role)) {
    const lignes = await prisma.submission
      .findMany({
        where:
          "fiches" in cible
            ? { id: { in: [...cible.fiches] } }
            : { replies: { some: { id: cible.reponse } } },
        select: { details: true },
      })
      .catch(() => {
        throw new Error("forbidden");
      });
    if (lignes.some((l) => estApporteur(l.details))) throw new Error("forbidden");
  }
  const name = (session.user as { name?: string }).name ?? session.user.id;
  return { userId: session.user.id, role, name };
}

// ============================================================
// replyToSubmissionAction
// ============================================================

const replySchema = z.object({
  submissionId: z.string().uuid(),
  subject: z.string().min(2).max(500),
  // Ancien champ (markdown léger), gardé pour les appelants existants. Le composeur envoie `corps`.
  bodyMarkdown: z.string().min(1).max(50_000).optional(),
  // Document de l'éditeur : validé à part par `analyserCorps` (schéma strict).
  corps: z.unknown().optional(),
  template: z
    .enum(["default", "audit_followup", "intervention_followup", "custom"])
    .default("default"),
  internalNote: z.string().max(2000).optional(),
});

/**
 * Lit le corps d'une demande : le document de l'éditeur (prioritaire) ou l'ancien texte.
 * Sert à l'aperçu ET à l'envoi, pour que les deux montrent exactement le même HTML.
 */
function lireCorps(data: {
  corps?: unknown;
  bodyMarkdown?: string | undefined;
}): { ok: true; corps?: CorpsReponse; bodyMarkdown?: string } | { ok: false; error: string } {
  if (data.corps !== undefined) {
    const r = analyserCorps(data.corps);
    if (!r.ok) return { ok: false, error: "corps_invalide" };
    if (corpsEstVide(r.corps)) return { ok: false, error: "corps_vide" };
    return { ok: true, corps: r.corps };
  }
  if (data.bodyMarkdown && data.bodyMarkdown.trim() !== "") {
    return { ok: true, bodyMarkdown: data.bodyMarkdown };
  }
  return { ok: false, error: "corps_vide" };
}

/** Rendu partagé par l'envoi et l'aperçu : une seule fonction, un seul HTML. */
async function rendreReponse(
  submission: {
    locale: Parameters<typeof renderEmailTemplate>[1];
    details: unknown;
    contactEmail: string;
  },
  subject: string,
  contenu: { corps?: CorpsReponse | undefined; bodyMarkdown?: string | undefined },
): Promise<{ subject: string; html: string; text: string }> {
  const charge = {
    subject,
    ...(contenu.corps ? { corps: contenu.corps } : { bodyMarkdown: contenu.bodyMarkdown ?? "" }),
  };
  // 🔑 Un candidat APPORTEUR reçoit l'habillage apporteur (sans bouton d'appel client ni
  // signature de cabinet) et le lien d'opposition : l'adresse déchiffrée sert au jeton du lien.
  // Pour toute autre réponse, le rendu est celui d'avant, à l'octet près.
  return estApporteur(submission.details)
    ? renderEmailTemplate(
        "submission-reply",
        submission.locale,
        { ...charge, apporteur: true },
        { destinataire: decryptPii(submission.contactEmail) },
      )
    : renderEmailTemplate("submission-reply", submission.locale, charge);
}

export type ReplyToSubmissionState =
  | { ok: true; replyId: string }
  // replyId présent si la reply a été persistée mais l'envoi a échoué (enqueue KO)
  // → l'admin peut la réessayer via retryFailedReplyAction.
  | { ok: false; error: string; replyId?: string };

export async function replyToSubmissionAction(
  input: z.input<typeof replySchema>,
): Promise<ReplyToSubmissionState> {
  let session: { userId: string; role: string; name: string };
  try {
    session = await requireAdminWriteSession({ fiches: [input.submissionId] });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unauthorized";
    return { ok: false, error: msg };
  }

  const parsed = replySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Champs invalides",
    };
  }
  const data = parsed.data;
  const contenu = lireCorps(data);
  if (!contenu.ok) return { ok: false, error: contenu.error };

  const submission = await prisma.submission.findUnique({
    where: { id: data.submissionId },
  });
  if (!submission) return { ok: false, error: "submission_not_found" };

  // 0. Pré-vol : déchiffrer + valider l'adresse DANS le process web (qui a la
  //    clé). Si l'adresse est illisible (clé absente → placeholder) ou invalide,
  //    on échoue AVANT de créer une reply orpheline, avec une erreur claire.
  const adresseDeLaDemande = decryptPii(submission.contactEmail);
  if (!isDecryptedEmailUsable(adresseDeLaDemande)) {
    return { ok: false, error: "invalid_recipient" };
  }
  // 0 bis. Pré-vol L4c : une adresse déjà en rebond dur ou une personne mise à l'écart ne reçoit
  //    rien (chaque rebond de plus abîme la réputation du domaine pour tous les envois). Le worker
  //    relit la mise à l'écart au départ, mais PAS le rebond dur d'une réponse : ce pré-vol est le
  //    seul garde sur ce point. On refuse AVANT de créer une ligne.
  const refus = await refusPreVol(adresseDeLaDemande);
  if (refus !== null) return { ok: false, error: refus };

  // 1. Pre-render template HTML + plain text via @react-email/render.
  let rendered: { subject: string; html: string; text: string };
  try {
    rendered = await rendreReponse(submission, data.subject, contenu);
  } catch (e) {
    Sentry.captureException(e);
    return { ok: false, error: "render_failed" };
  }

  // 2. Create SubmissionReply + update Submission cache cols en transaction.
  const replyId = await prisma
    .$transaction(async (tx) => {
      const reply = await tx.submissionReply.create({
        data: {
          submissionId: submission.id,
          repliedByUserId: session.userId,
          repliedByName: session.name,
          toEmail: submission.contactEmail,
          subject: data.subject,
          bodyHtml: rendered.html,
          bodyText: rendered.text,
          deliveryStatus: "pending",
          ...(data.internalNote ? { internalNote: data.internalNote } : {}),
          templateUsed: data.template,
        },
      });

      await tx.submission.update({
        where: { id: submission.id },
        data: {
          replyCount: { increment: 1 },
          needsAttention: false,
          ...(submission.status === "new" ? { status: "in_progress" as const } : {}),
        },
      });

      return reply.id;
    })
    .catch((e) => {
      Sentry.captureException(e);
      return null;
    });

  if (!replyId) return { ok: false, error: "db_failed" };

  // 3. Enqueue email (le worker re-déchiffre l'adresse depuis la DB → PAS de PII
  //    dans le payload de queue). Si l'enqueue échoue (queue indisponible), on
  //    marque la reply `failed` (rejouable) et on remonte l'échec à l'admin
  //    (plus de faux succès pendant que la reply reste `pending` éternellement).
  let enqueued = false;
  try {
    const res = await enqueueEmail("submission-reply", "", submission.locale, {
      replyId,
      subject: data.subject,
      submissionId: submission.id,
    });
    enqueued = res.enqueued;
  } catch (e) {
    Sentry.captureException(e);
  }

  revalidatePath(adminPath("fr", "contacts/messages"));
  revalidatePath(adminPath("fr", `contacts/messages/${submission.id}`));
  // Sprint Notif Infra 2026-05-26 / fix P1-1 audit 2026-05-27 — invalide le
  // compteur unread cached du badge sidebar.
  updateTag("admin:contacts-unread");
  updateTag(INBOX_COUNTS_TAG);

  if (!enqueued) {
    await prisma.submissionReply
      .update({
        where: { id: replyId },
        data: {
          deliveryStatus: "failed",
          failedAt: new Date(),
          errorMsg: "enqueue_failed (file d'envoi indisponible)",
        },
      })
      .catch((e) => Sentry.captureException(e));
    return { ok: false, error: "enqueue_failed", replyId };
  }

  // ── REPONDRE ARRETE LES RELANCES EN ATTENTE ────────────────────────────
  // Demande de Will, mot pour mot : « je voudrais pouvoir repondre manuellement
  // sans passer par le circuit normal, pour eviter d'avoir des messages en
  // doublons ». Les rappels « ton dossier t'attend » sont des jobs RETARDES qui
  // dorment dans Redis jusqu'a J+2 et J+7 ; rien ne les arretait parce qu'on
  // avait repondu.
  //
  // 🔴 DEUX CONDITIONS, ET J'AVAIS OUBLIE LES DEUX.
  //
  // 1. SEULEMENT SUR UN DOSSIER APPORTEUR. `annulerRelancesLeadApporteur`
  //    retrouve les jobs par l'EMPREINTE DE L'ADRESSE, jamais par la fiche — et
  //    `ReplyComposer` est monte sur TOUTE fiche de la console. Sans ce garde,
  //    repondre a un simple message /contact retirait, en silence, les relances
  //    programmees par la candidature d'apporteur de la meme personne, et
  //    inscrivait au journal des envois un motif qui designe une reponse faite
  //    sur un AUTRE dossier.
  //
  //    ⚠️ Le garde existait deja, dix lignes plus bas, dans `transitions.ts` —
  //    avec le commentaire qui decrit ce scenario mot pour mot. Je l'avais ecrit
  //    et pas applique ici : corriger le cas qu'on vous nomme n'est pas corriger
  //    la famille.
  //
  // 2. SEULEMENT SI LA REPONSE EST PARTIE. Ce bloc tournait AVANT le
  //    branchement ci-dessus : file indisponible ⇒ la personne ne recevait NI la
  //    reponse NI les relances, et le journal affirmait un envoi qui n'avait pas
  //    eu lieu. Elle sortait du tunnel en silence.
  //
  // Best-effort a partir d'ici : un retrait qui echoue ne transforme pas une
  // reponse PARTIE en echec — sinon Will recommence, et la personne recoit deux
  // fois la meme reponse. C'est exactement le doublon qu'on evite.
  if (estApporteur(submission.details)) {
    const adresseClaire = decryptPii(submission.contactEmail);
    if (adresseClaire) {
      try {
        await annulerRelancesLeadApporteur(
          adresseClaire,
          "Envoi annulé : une réponse a été envoyée depuis la console.",
        );
      } catch (e) {
        Sentry.captureException(e, { tags: { step: "annuler-relances-apres-reponse" } });
      }
    }
  }

  return { ok: true, replyId };
}

// ============================================================
// apercuReponseAction — l'aperçu est le HTML que l'envoi produira (même fonction).
// ============================================================

const apercuSchema = z.object({
  submissionId: z.string().uuid(),
  subject: z.string().max(500),
  corps: z.unknown(),
});

export type ApercuReponse =
  { ok: true; html: string; objet: string } | { ok: false; error: string };

export async function apercuReponseAction(
  input: z.input<typeof apercuSchema>,
): Promise<ApercuReponse> {
  try {
    await requireAdminWriteSession({ fiches: [input.submissionId] });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "unauthorized" };
  }
  const parsed = apercuSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const contenu = lireCorps({ corps: parsed.data.corps });
  if (!contenu.ok) return { ok: false, error: contenu.error };
  const submission = await prisma.submission.findUnique({
    where: { id: parsed.data.submissionId },
    select: { locale: true, details: true, contactEmail: true },
  });
  if (!submission) return { ok: false, error: "submission_not_found" };
  try {
    const rendu = await rendreReponse(submission, parsed.data.subject.trim() || "Réponse", contenu);
    // Aperçu : le HTML est celui de l'envoi, mais ses secrets sont masqués et ses liens personnels
    // rendus inertes (le lien d'opposition d'un apporteur ne doit jamais atteindre le navigateur).
    const masque = masquerSecretsEmail({
      subject: rendu.subject,
      html: rendu.html,
      text: rendu.text,
    });
    return { ok: true, html: rendreLiensOuvrables(masque.html), objet: masque.subject };
  } catch (e) {
    Sentry.captureException(e);
    return { ok: false, error: "render_failed" };
  }
}

// ============================================================
// archive / unarchive
// ============================================================

const idsSchema = z.object({ ids: z.array(z.string().uuid()).min(1).max(500) });
const singleIdSchema = z.object({ id: z.string().uuid() });

// 🔴 LES QUATRE GESTES UNITAIRES PASSENT PAR `transitions.ts`, ET C'EST LE FOND
// DE CETTE PR. Chacun écrivait ses propres colonnes ici, et « Archiver »
// n'annulait PAS les relances en attente : une personne archivée continuait de
// recevoir « ton dossier t'attend » à J+2 et J+7, depuis des jobs retardés qui
// dorment dans Redis. Ça ne se voit jamais depuis la console — ça se voit dans
// sa boîte à elle.
//
// ⚠️ Les gestes EN LOT restent ci-dessous en `updateMany` : ils traitent
// jusqu'à 500 lignes, et 500 transactions séquentielles feraient expirer
// l'action. Ils annulent les relances en une passe APRÈS l'écriture.

/** Nombre de relances retirees de la file — `0` est une reponse, pas un echec. */
export interface ResultatGeste {
  ok: boolean;
  relancesRetirees?: number;
  /** Pourquoi le geste est refusé, quand l'administrateur doit le lire (dossier apporteur ouvert). */
  message?: string;
}

async function geste(
  id: string,
  transition:
    "traite" | "archiver" | "desarchiver" | "sans-suite" | "remettre" | "repondu-ailleurs",
): Promise<ResultatGeste> {
  let session: { userId: string };
  try {
    session = await requireAdminWriteSession({ fiches: [id] });
  } catch {
    return { ok: false };
  }
  const parsed = singleIdSchema.safeParse({ id });
  if (!parsed.success) return { ok: false };
  // 🔑 « Sans suite » : même refus que « Non retenu » — un dossier d'apporteur ouvert (contrat en
  // cours ou signé) se ferme depuis sa fiche apporteur, jamais par un classement. Contrôle APRÈS la
  // session (jamais de lecture de la base pour un appel non connecté) ; si la lecture échoue, on ne
  // classe pas non plus (mieux vaut un refus qu'un contrat orphelin).
  if (transition === "sans-suite") {
    try {
      const refus = await refusSiDossierOuvert(parsed.data.id);
      if (refus) return { ok: false, message: refus };
    } catch (err) {
      Sentry.captureException(err, { tags: { action: "sans-suite", step: "dossier-ouvert" } });
      return { ok: false, message: "Le contrôle du dossier a échoué. Réessayez dans un instant." };
    }
  }
  const res = await appliquerTransition(parsed.data.id, transition, session.userId);
  return { ok: res.ok, relancesRetirees: res.relancesRetirees };
}

/**
 * Marquer traité — RANGER, sans clore.
 *
 * 🔴 Ce geste passait par `updateSubmissionAction`, le formulaire général de la
 * fiche, et pas par la table des transitions. Conséquence invisible : le témoin
 * qui prouve que « traité » n'annule PAS les relances gardait du code que la
 * production n'exécutait jamais. Il serait resté vert le jour où le vrai
 * « marquer traité » se serait mis à couper des relances légitimes.
 *
 * Au passage, ce chemin-ci n'écrit QUE deux colonnes : il ne peut pas emporter
 * les notes internes, contrairement au formulaire général — c'est exactement le
 * défaut réparé le 19/09.
 */
export async function marquerTraiteAction(id: string): Promise<ResultatGeste> {
  return geste(id, "traite");
}

export async function archiveSubmissionAction(id: string): Promise<ResultatGeste> {
  return geste(id, "archiver");
}

export async function unarchiveSubmissionAction(id: string): Promise<ResultatGeste> {
  return geste(id, "desarchiver");
}

/**
 * Classer sans suite : on a décidé de ne pas donner suite.
 *
 * Même effet de base qu'archiver — les relances s'arrêtent par le MÊME
 * chemin (aucune purge automatique ne s'applique) — plus une marque lisible sur la fiche et une
 * entrée au journal d'activité. La console peut alors distinguer « écarté » de
 * « rangé », ce qu'un seul `status: archived` ne permettait pas.
 */
export async function classerSansSuiteAction(id: string): Promise<ResultatGeste> {
  return geste(id, "sans-suite");
}

/**
 * « Prêt à signer » — envoie le candidat apporteur vers Axion Partners, l'outil
 * du contrat (INT-T22, ADR 0051 §c). C'est ce clic, et lui seul, qui émet
 * `candidature.recue` : jamais la réception du dossier.
 *
 * 🔑 LA MÊME GARDE QUE « Sans suite », délibérément. Ce sont les deux issues de
 * la même décision sur la même fiche (ADR 0051 §f) : les garder différemment
 * ferait qu'un rôle puisse écarter un candidat sans pouvoir le transmettre, ou
 * l'inverse — la divergence que `aucune-liste-de-roles-recopiee.spec.ts`
 * décrit. Le geste n'engage pas l'organisme (le contrat se signe dans Partners,
 * sous ses propres gardes) et la charge ne porte aucune coordonnée : Partners
 * les tire par une route authentifiée, plafonnée et journalisée.
 *
 * Le bouton n'apparaît que pour un apporteur, mais la décision est au serveur :
 * `marquerPretASigner` refuse une fiche qui n'en est pas une, ou sans suite.
 */
export async function marquerPretASignerAction(id: string): Promise<ResultatPretASigner> {
  let session: { userId: string };
  try {
    session = await requireAdminWriteSession({ fiches: [id] });
  } catch {
    return { ok: false, erreur: "interdit" };
  }
  const parsed = singleIdSchema.safeParse({ id });
  if (!parsed.success) return { ok: false, erreur: "introuvable" };
  return marquerPretASigner(parsed.data.id, session.userId);
}

/** Remettre à traiter : la fiche redevient visible dans « à traiter ». */
export async function remettreATraiterAction(id: string): Promise<ResultatGeste> {
  return geste(id, "remettre");
}

/**
 * « J'ai répondu ailleurs — arrête tout ».
 *
 * Pour les réponses faites depuis Gmail, au téléphone ou de vive voix. Elle ne
 * change aucun statut : elle retire les relances en attente et horodate le
 * geste. Une réponse n'est pas toujours une clôture, et décider à la place de
 * Will coûterait plus cher que de ne rien décider.
 */
export async function reponduHorsCircuitAction(id: string): Promise<ResultatGeste> {
  return geste(id, "repondu-ailleurs");
}

/**
 * Enregistrer une opposition reçue AUTREMENT que par le lien de désinscription
 * — au téléphone, par retour d'e-mail, de vive voix.
 *
 * 🔴 CE GESTE MANQUAIT, ET SON ABSENCE SE VOYAIT CHEZ LA PERSONNE. Une
 * opposition dite à Will ne s'enregistrait nulle part : il fallait attendre
 * qu'elle clique sur un lien dans un message qu'elle venait de dire ne plus
 * vouloir. Entre-temps, les relances déjà programmées partaient.
 *
 * Passe par le MÊME chemin que le lien (`enregistrerOppositionPourAdresse`) :
 * empreinte posée, CRM prévenu, envois programmés retirés. Un second chemin
 * aurait oublié l'un des trois.
 */
export async function enregistrerOppositionDepuisFicheAction(
  id: string,
): Promise<{ ok: boolean; dejaOpposee?: boolean; erreur?: "introuvable" | "sans-adresse" }> {
  try {
    await requireAdminWriteSession({ fiches: [id] });
  } catch {
    return { ok: false };
  }
  const parsed = singleIdSchema.safeParse({ id });
  if (!parsed.success) return { ok: false };

  const ligne = await prisma.submission.findUnique({
    where: { id: parsed.data.id },
    select: { contactEmail: true, deletedAt: true },
  });
  if (!ligne || ligne.deletedAt) return { ok: false, erreur: "introuvable" };

  // Une fiche effacée (art. 17) porte une adresse synthétique : y poser une
  // opposition n'apprendrait rien à personne et créerait une ligne fantôme.
  const adresse = decryptPii(ligne.contactEmail);
  if (!adresse || adresse.endsWith("@erased.local")) {
    return { ok: false, erreur: "sans-adresse" };
  }

  const r = await enregistrerOppositionPourAdresse(adresse, { origine: "console-admin" });
  if (!r.ok) return { ok: false };

  revalidatePath(adminPath("fr", "contacts/messages"));
  revalidatePath(adminPath("fr", "contacts/commercial"));
  updateTag(INBOX_COUNTS_TAG);
  return { ok: true, dejaOpposee: r.dejaOpposee };
}

export async function bulkArchiveSubmissionsAction(ids: string[]): Promise<{ archived: number }> {
  try {
    await requireAdminWriteSession({ fiches: ids });
  } catch {
    return { archived: 0 };
  }
  const parsed = idsSchema.safeParse({ ids });
  if (!parsed.success) return { archived: 0 };
  // Les adresses sont lues AVANT l'écriture : après, le filtre `archivedAt:
  // null` ne retrouve plus les lignes que cet appel vient de fermer.
  const concernes = await prisma.submission.findMany({
    where: { id: { in: parsed.data.ids }, archivedAt: null },
    select: { contactEmail: true, details: true },
  });
  const result = await prisma.submission.updateMany({
    where: { id: { in: parsed.data.ids }, archivedAt: null },
    data: { archivedAt: new Date(), needsAttention: false, status: "archived" },
  });
  // Même règle que le geste unitaire : archiver CLÔT, donc plus aucune relance
  // ne part. En lot on ne rend pas le compte — l'écran n'a pas où le dire — mais
  // le retrait doit avoir lieu, sinon archiver cinquante fiches d'un coup
  // laisserait cinquante « ton dossier t'attend » en vol.
  for (const c of concernes) {
    // 🔑 SEULS les dossiers apporteurs, comme pour le geste unitaire : les
    // relances se retrouvent par l'ADRESSE, et archiver un simple message
    // /contact de quelqu'un tuerait celles que sa candidature a programmées.
    if (!estApporteur(c.details)) continue;
    try {
      // ⚠️ `decryptPii` DANS le filet : un chiffré altéré lève, et il
      // interromprait la boucle APRES que les 500 fiches ont été archivées —
      // les suivantes garderaient leurs relances, sans que rien ne le dise.
      const adresse = decryptPii(c.contactEmail);
      if (!adresse) continue;
      await annulerRelancesLeadApporteur(adresse, "Envoi annulé : la fiche a été archivée.");
    } catch {
      // Un retrait qui échoue ne défait pas un archivage acquis.
    }
  }
  revalidatePath(adminPath("fr", "contacts/messages"));
  updateTag("admin:contacts-unread");
  updateTag(INBOX_COUNTS_TAG);
  return { archived: result.count };
}

export async function bulkUnarchiveSubmissionsAction(
  ids: string[],
): Promise<{ unarchived: number }> {
  try {
    await requireAdminWriteSession({ fiches: ids });
  } catch {
    return { unarchived: 0 };
  }
  const parsed = idsSchema.safeParse({ ids });
  if (!parsed.success) return { unarchived: 0 };
  const result = await prisma.submission.updateMany({
    where: { id: { in: parsed.data.ids }, archivedAt: { not: null } },
    data: { archivedAt: null, status: "in_progress" },
  });
  revalidatePath(adminPath("fr", "contacts/messages"));
  updateTag("admin:contacts-unread");
  updateTag(INBOX_COUNTS_TAG);
  return { unarchived: result.count };
}

// ============================================================
// soft-delete / restore (Corbeille — 2026-07-10)
// ============================================================
//
// Corbeille récupérable : `deletedAt` non null masque le message de tous les
// listings sauf l'onglet « Corbeille ». Restauration = deletedAt→null. La
// suppression DÉFINITIVE reste l'effacement RGPD (`eraseSubmissionAction`,
// super_admin, dans admin-submissions/actions.ts).

export type ResultatCorbeille = { ok: boolean; message?: string; avertissement?: string };

/** Mise à la corbeille d'UNE fiche : partagée entre l'action unitaire et le lot. */
async function mettreUneFicheALaCorbeille(userId: string, id: string): Promise<ResultatCorbeille> {
  const avant = await prisma.submission.findUnique({
    where: { id },
    select: { contactEmail: true },
  });
  // Garde ET écriture dans la même transaction, sous verrou de ligne : un dossier apporteur ou
  // une décision « retenu » posés entre la lecture et l'écriture ne passent pas à travers.
  let decision: Awaited<ReturnType<typeof garderSuppressionCandidat>> | null = null;
  let mise = false;
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM submissions WHERE id = ${id}::uuid FOR UPDATE`;
    decision = await garderSuppressionCandidat(id, tx);
    if (!decision.corbeillePermise) return;
    const r = await tx.submission.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date(), needsAttention: false },
    });
    if (r.count !== 1) return; // déjà à la corbeille (ou disparue) : rien à journaliser
    mise = true;
    // Trace SANS nom ni e-mail : seulement qui, quoi, quand (horodatage de la ligne).
    await tx.activityLog.create({
      data: {
        adminUserId: userId,
        action: "submission.trashed",
        targetType: "submission",
        targetId: id,
        changes: {},
      },
    });
  });
  const d = decision as Awaited<ReturnType<typeof garderSuppressionCandidat>> | null;
  if (d && !d.corbeillePermise) {
    return { ok: false, message: d.refus ?? "Corbeille refusée : archivez ce dossier." };
  }
  if (!mise) return { ok: false, message: "Cette fiche est déjà à la corbeille." };
  // Une fiche à la corbeille ne doit plus recevoir les relances J+2 / J+7 programmées.
  if (avant?.contactEmail) {
    try {
      const adresse = decryptPii(avant.contactEmail);
      if (adresse) {
        await annulerRelancesLeadApporteur(adresse, "Envoi annulé : fiche mise à la corbeille.");
      }
    } catch (err) {
      Sentry.captureException(err, {
        tags: { action: "softDeleteSubmissionAction", step: "annuler-relances" },
      });
    }
  }
  return d?.avertissement ? { ok: true, avertissement: d.avertissement } : { ok: true };
}

function rafraichirApresCorbeille(): void {
  revalidatePath(adminPath("fr", "contacts/messages"));
  revalidatePath(adminPath("fr", "contacts/commercial"));
  updateTag("admin:contacts-unread");
  updateTag(INBOX_COUNTS_TAG);
}

export async function softDeleteSubmissionAction(id: string): Promise<ResultatCorbeille> {
  let userId: string;
  try {
    userId = (await requireAdminWriteSession({ fiches: [id] })).userId;
  } catch {
    return { ok: false };
  }
  const parsed = singleIdSchema.safeParse({ id });
  if (!parsed.success) return { ok: false };
  const r = await mettreUneFicheALaCorbeille(userId, parsed.data.id);
  if (r.ok) rafraichirApresCorbeille();
  return r;
}

/** Corbeille en lot : même logique fiche par fiche, détail ok / refusé + raison. */
export async function bulkCorbeilleCandidatsAction(ids: string[]): Promise<{
  ok: boolean;
  details: { id: string; ok: boolean; raison?: string; avertissement?: string }[];
}> {
  let userId: string;
  try {
    userId = (await requireAdminWriteSession({ fiches: ids })).userId;
  } catch {
    return {
      ok: false,
      details: ids.map((id) => ({ id, ok: false, raison: "Permission insuffisante." })),
    };
  }
  const parsed = z.array(z.string().uuid()).min(1).max(100).safeParse(ids);
  if (!parsed.success) {
    return {
      ok: false,
      details: ids.map((id) => ({ id, ok: false, raison: "Liste invalide (100 max)." })),
    };
  }
  const details: { id: string; ok: boolean; raison?: string; avertissement?: string }[] = [];
  // Doublons écartés ; un échec isolé n'interrompt pas le lot (comme `bulkEffacerCandidatsAction`).
  for (const id of new Set(parsed.data)) {
    try {
      const r = await mettreUneFicheALaCorbeille(userId, id);
      details.push({
        id,
        ok: r.ok,
        ...(r.message ? { raison: r.message } : {}),
        ...(r.avertissement ? { avertissement: r.avertissement } : {}),
      });
    } catch (err) {
      Sentry.captureException(err, { tags: { action: "bulkCorbeilleCandidatsAction" } });
      details.push({ id, ok: false, raison: "Mise à la corbeille impossible : réessayez." });
    }
  }
  if (details.some((d) => d.ok)) rafraichirApresCorbeille();
  return { ok: details.every((d) => d.ok), details };
}

export async function restoreSubmissionAction(
  id: string,
): Promise<{ ok: boolean; message?: string }> {
  let userId: string;
  try {
    userId = (await requireAdminWriteSession({ fiches: [id] })).userId;
  } catch {
    return { ok: false };
  }
  const parsed = singleIdSchema.safeParse({ id });
  if (!parsed.success) return { ok: false };
  const restauree = await prisma.$transaction(async (tx) => {
    const r = await tx.submission.updateMany({
      where: { id: parsed.data.id, deletedAt: { not: null } },
      data: { deletedAt: null },
    });
    if (r.count !== 1) return false;
    await tx.activityLog.create({
      data: {
        adminUserId: userId,
        action: "submission.restored",
        targetType: "submission",
        targetId: parsed.data.id,
        changes: {},
      },
    });
    return true;
  });
  if (!restauree)
    return { ok: false, message: "Rien à restaurer : la fiche n'est pas à la corbeille." };
  rafraichirApresCorbeille();
  return { ok: true };
}

// ============================================================
// markNeedsAttentionAction
// ============================================================

export async function markNeedsAttentionAction(
  id: string,
  value: boolean,
): Promise<{ ok: boolean }> {
  try {
    await requireAdminWriteSession({ fiches: [id] });
  } catch {
    return { ok: false };
  }
  const parsed = singleIdSchema.safeParse({ id });
  if (!parsed.success) return { ok: false };
  await prisma.submission.update({
    where: { id: parsed.data.id },
    data: { needsAttention: value },
  });
  revalidatePath(adminPath("fr", "contacts/messages"));
  updateTag("admin:contacts-unread");
  updateTag(INBOX_COUNTS_TAG);
  return { ok: true };
}

// ============================================================
// retryFailedReplyAction
// ============================================================

export async function retryFailedReplyAction(
  replyId: string,
  options?: { confirmeVerification?: boolean },
): Promise<{ ok: boolean; error?: string }> {
  try {
    await requireAdminWriteSession({ reponse: replyId });
  } catch {
    return { ok: false, error: "unauthorized" };
  }
  const parsed = z.string().min(1).max(64).safeParse(replyId);
  if (!parsed.success) return { ok: false, error: "invalid_id" };

  const reply = await prisma.submissionReply.findUnique({
    where: { id: parsed.data },
    include: { submission: { select: { id: true, locale: true } } },
  });
  if (!reply) return { ok: false, error: "not_found" };

  // Seule une réponse `failed` se rejoue : un rebond (`bounced`) est une adresse
  // refusée par le serveur du destinataire, sans type (définitif ou temporaire).
  if (reply.deliveryStatus !== "failed") {
    return { ok: false, error: "not_retryable" };
  }

  // Une issue INCONNUE (« on ne sait pas si l'e-mail est parti ») ne se rejoue qu'après la
  // vérification d'un humain dans ZeptoMail : sans elle, le worker enverrait peut-être une
  // seconde fois un message déjà parti.
  if (estIssueInconnue(reply.errorMsg) && options?.confirmeVerification !== true) {
    return { ok: false, error: "verification_requise" };
  }

  // Pré-vol L4c : l'adresse a pu donner un rebond dur depuis le premier essai.
  const refus = await refusPreVol(decryptPii(reply.toEmail));
  if (refus !== null) return { ok: false, error: refus };

  // Prise atomique : un seul appel passe de `failed` à `pending`. Un second clic
  // simultané (ou un nouvel essai automatique déjà en cours) trouve 0 ligne.
  const prise = await prisma.submissionReply.updateMany({
    // `retryCount` lu : une ligne rejouée et de nouveau échouée depuis la lecture (peut-être en
    // issue inconnue, sans vérification) n'est pas reprise sur la foi de l'ancien état.
    // Motif lu : une issue inconnue peut aussi s'écrire sans toucher au compteur.
    where: {
      id: reply.id,
      deliveryStatus: "failed",
      retryCount: reply.retryCount,
      errorMsg: reply.errorMsg,
    },
    data: {
      deliveryStatus: "pending",
      retryCount: { increment: 1 },
      // Heure de la DERNIÈRE tentative, jamais null : la veille et « Marquer comme envoyée » la
      // reprennent ; à null, elles retombaient sur la date du premier envoi. Les lecteurs
      // conditionnent sur le statut : une ligne `pending` ou `sent` n'est pas un échec.
      failedAt: new Date(),
      errorMsg: null,
    },
  });
  if (prise.count === 0) return { ok: false, error: "not_retryable" };

  let enqueued = false;
  try {
    // Pas de PII dans le payload : le worker re-déchiffre depuis la DB.
    const res = await enqueueEmail("submission-reply", "", reply.submission.locale, {
      replyId: reply.id,
      subject: reply.subject,
      submissionId: reply.submissionId,
    });
    enqueued = res.enqueued;
  } catch (e) {
    Sentry.captureException(e);
  }
  if (!enqueued) {
    await prisma.submissionReply
      .updateMany({
        where: { id: reply.id, deliveryStatus: "pending" },
        data: {
          deliveryStatus: "failed",
          failedAt: new Date(),
          errorMsg: "enqueue_failed (file d'envoi indisponible)",
        },
      })
      .catch((e) => Sentry.captureException(e));
    return { ok: false, error: "enqueue_failed" };
  }

  revalidatePath(adminPath("fr", `contacts/messages/${reply.submissionId}`));
  return { ok: true };
}

// ============================================================
// renvoyerReponseAction (lot L4c) — une NOUVELLE ligne, jamais une réécriture
// ============================================================
//
// « Renvoyer » écrit une nouvelle réponse : l'ancienne ligne reste telle qu'elle est (son état, son
// historique), et l'adresse de la demande ne change pas. Avec `autreAdresse`, la nouvelle ligne
// part à cette adresse (chiffrée dans `toEmail`, comme toutes les autres) ; la demande garde la
// sienne. Deux clics sur le même formulaire (même jeton) ne font qu'une ligne : l'identifiant de la
// nouvelle ligne se calcule depuis le jeton, la base refuse le doublon.

const renvoiSchema = z.object({
  replyId: z.string().min(1).max(64),
  /** Jeton du formulaire : le même pour tous les clics d'un même geste. */
  jeton: z.string().min(8).max(64),
  autreAdresse: z.string().trim().min(3).max(254).email().optional(),
  /** Case cochée après avoir cherché le destinataire dans ZeptoMail (issue inconnue). */
  confirmeVerification: z.boolean().optional(),
});

export type RenvoiReponseState =
  | { ok: true; replyId: string; dejaFait?: boolean }
  | { ok: false; error: string; replyId?: string };

export async function renvoyerReponseAction(
  input: z.input<typeof renvoiSchema>,
): Promise<RenvoiReponseState> {
  let session: { userId: string; role: string; name: string };
  try {
    session = await requireAdminWriteSession({ reponse: input.replyId });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "unauthorized" };
  }
  const parsed = renvoiSchema.safeParse(input);
  if (!parsed.success) {
    const champ = parsed.error.issues[0]?.path[0];
    return { ok: false, error: champ === "autreAdresse" ? "adresse_invalide" : "invalid_input" };
  }
  const data = parsed.data;

  // Autre adresse : réservée au rôle qui voit les coordonnées des fiches, jamais une adresse de
  // la maison ni une adresse d'effacement.
  if (data.autreAdresse) {
    const { peutVoirEmailsDesFiches } =
      await import("@/features/admin-emails/emails-de-la-personne");
    if (!peutVoirEmailsDesFiches(session.role)) return { ok: false, error: "forbidden" };
    const domaine = data.autreAdresse.toLowerCase().split("@").pop() ?? "";
    if (domaine === "axion-ia.com" || domaine === "erased.local") {
      return { ok: false, error: "adresse_invalide" };
    }
  }

  let source;
  try {
    source = await prisma.submissionReply.findUnique({
      where: { id: data.replyId },
      select: {
        id: true,
        submissionId: true,
        toEmail: true,
        subject: true,
        bodyHtml: true,
        bodyText: true,
        templateUsed: true,
        deliveryStatus: true,
        errorMsg: true,
        sentAt: true,
        livraisonEvenement: true,
        submission: { select: { id: true, locale: true } },
      },
    });
  } catch (e) {
    Sentry.captureException(e);
    return { ok: false, error: "db_failed" };
  }
  if (!source) return { ok: false, error: "not_found" };

  // Ce qui se renvoie : un rebond, un échec, ou une réponse « retardée » (boîte pleine) depuis plus
  // de 24 h après le premier envoi. Une réponse en cours, remise ou signalée comme indésirable ne se renvoie pas.
  if (source.deliveryStatus === "complained") return { ok: false, error: "plainte_indesirable" };
  const retardeeAssezLongtemps =
    source.deliveryStatus === "sent" &&
    source.livraisonEvenement === "rebond-mou" &&
    delaiRenvoiAtteint(source.sentAt, new Date());
  if (
    source.deliveryStatus !== "bounced" &&
    source.deliveryStatus !== "failed" &&
    !retardeeAssezLongtemps
  ) {
    return { ok: false, error: "not_resendable" };
  }
  if (estIssueInconnue(source.errorMsg) && data.confirmeVerification !== true) {
    return { ok: false, error: "verification_requise" };
  }

  const autre = data.autreAdresse ? data.autreAdresse.toLowerCase() : null;
  const adresse = autre ?? decryptPii(source.toEmail);
  if (!isDecryptedEmailUsable(adresse)) return { ok: false, error: "invalid_recipient" };

  const refus = await refusPreVol(adresse);
  if (refus !== null) return { ok: false, error: refus };

  // Identifiant calculé depuis la réponse d'origine et le jeton : le même geste donne toujours le
  // même identifiant, donc une seule ligne (la clé primaire refuse la seconde).
  // L'adresse visée entre dans le calcul : le même jeton avec une autre adresse est un autre geste.
  const nouvelId = `rnv${createHash("sha256").update(`${source.id}:${data.jeton}:${adresse.toLowerCase()}`).digest("hex").slice(0, 32)}`;

  // Autre adresse : le lien d'opposition de l'HTML copié porte l'adresse d'origine (lisible dans
  // un jeton « op1 ») et inscrirait une opposition au nom de l'autre personne. On le remplace par
  // le jeton de la bonne adresse, dans l'HTML comme dans le texte.
  const remplacerJeton = (texte: string): string =>
    autre
      ? texte.replace(
          /(\/api\/unsubscribe\?token=)op[12]\.[A-Za-z0-9_.-]+/g,
          (_m, debut: string) => `${debut}${jetonOpposition(autre)}`,
        )
      : texte;

  const creee = await prisma
    .$transaction(async (tx) => {
      await tx.submissionReply.create({
        data: {
          id: nouvelId,
          submissionId: source.submissionId,
          repliedByUserId: session.userId,
          repliedByName: session.name,
          toEmail: autre ? encryptPii(autre) : source.toEmail,
          subject: source.subject,
          bodyHtml: remplacerJeton(source.bodyHtml),
          bodyText: remplacerJeton(source.bodyText),
          deliveryStatus: "pending",
          internalNote: autre
            ? "Renvoi d'une réponse précédente, à une autre adresse."
            : "Renvoi d'une réponse précédente.",
          ...(source.templateUsed ? { templateUsed: source.templateUsed } : {}),
        },
      });
      // La demande garde son adresse ; seul le compteur de réponses avance.
      await tx.submission.update({
        where: { id: source.submissionId },
        data: { replyCount: { increment: 1 } },
      });
      await tx.activityLog.create({
        data: {
          adminUserId: session.userId,
          action: "submission.reply_resent",
          targetType: "submission",
          targetId: source.submissionId,
          // Aucune adresse : seulement si l'autre adresse a servi.
          changes: { autreAdresse: autre !== null },
        },
      });
      return true as const;
    })
    .catch((e: unknown) => {
      if ((e as { code?: unknown } | null)?.code === "P2002") return "deja" as const;
      Sentry.captureException(e);
      return null;
    });

  if (creee === "deja") {
    // Le même geste a déjà créé la ligne. Si elle est restée en échec (file en panne au premier
    // clic), ce n'est PAS un succès : rien n'est parti.
    const existante = await prisma.submissionReply
      .findUnique({ where: { id: nouvelId }, select: { deliveryStatus: true } })
      .catch(() => null);
    if (existante?.deliveryStatus === "failed") {
      return { ok: false, error: "enqueue_failed", replyId: nouvelId };
    }
    return { ok: true, replyId: nouvelId, dejaFait: true };
  }
  if (creee === null) return { ok: false, error: "db_failed" };

  let enqueued = false;
  try {
    // Pas de PII dans le payload : le worker re-déchiffre l'adresse depuis la base.
    const res = await enqueueEmail("submission-reply", "", source.submission.locale, {
      replyId: nouvelId,
      subject: source.subject,
      submissionId: source.submissionId,
    });
    enqueued = res.enqueued;
  } catch (e) {
    Sentry.captureException(e);
  }

  revalidatePath(adminPath("fr", `contacts/messages/${source.submissionId}`));
  updateTag("admin:contacts-unread");
  updateTag(INBOX_COUNTS_TAG);

  if (!enqueued) {
    await prisma.submissionReply
      .updateMany({
        where: { id: nouvelId, deliveryStatus: "pending" },
        data: {
          deliveryStatus: "failed",
          failedAt: new Date(),
          errorMsg: "enqueue_failed (file d'envoi indisponible)",
        },
      })
      .catch((e) => Sentry.captureException(e));
    return { ok: false, error: "enqueue_failed", replyId: nouvelId };
  }
  return { ok: true, replyId: nouvelId };
}

// ============================================================
// getReplyDeliveryStatusAction — polling léger du statut réel d'envoi
// (le worker met à jour deliveryStatus de façon asynchrone). Sert au
// ReplyComposer pour afficher « Réponse envoyée ✓ » ou l'erreur. Ne renvoie
// JAMAIS de PII.
// ============================================================

export type ReplyDeliveryStatus = "pending" | "sent" | "delivered" | "failed" | "bounced";

export async function getReplyDeliveryStatusAction(replyId: string): Promise<{
  status: ReplyDeliveryStatus;
  errorMsg: string | null;
  retryCount: number;
} | null> {
  try {
    await requireAdminWriteSession({ reponse: replyId });
  } catch {
    return null;
  }
  const parsed = z.string().min(1).max(64).safeParse(replyId);
  if (!parsed.success) return null;

  const reply = await prisma.submissionReply.findUnique({
    where: { id: parsed.data },
    select: { deliveryStatus: true, errorMsg: true, retryCount: true },
  });
  if (!reply) return null;

  return {
    status: reply.deliveryStatus as ReplyDeliveryStatus,
    errorMsg: reply.errorMsg,
    retryCount: reply.retryCount,
  };
}

// ============================================================
// marquerReponseEnvoyeeAction
// ============================================================

/**
 * Le fondateur a retrouvé l'e-mail dans ZeptoMail : on clôt une réponse « issue inconnue »
 * en `sent`, sans rien renvoyer. Même rôle que « Réessayer », qui peut déjà envoyer.
 */
export async function marquerReponseEnvoyeeAction(
  replyId: string,
): Promise<{ ok: boolean; error?: string }> {
  let session: { userId: string };
  try {
    session = await requireAdminWriteSession({ reponse: replyId });
  } catch {
    return { ok: false, error: "unauthorized" };
  }
  const parsed = z.string().min(1).max(64).safeParse(replyId);
  if (!parsed.success) return { ok: false, error: "invalid_id" };

  let r: Awaited<ReturnType<typeof marquerReponseEnvoyeeALaMain>>;
  try {
    r = await marquerReponseEnvoyeeALaMain({
      gabarit: "submission-reply",
      replyId: parsed.data,
      adminUserId: session.userId,
    });
  } catch (e) {
    Sentry.captureException(e);
    return { ok: false, error: "echec" };
  }
  if (!r.ok) return r;

  const ligne = await prisma.submissionReply.findUnique({
    where: { id: parsed.data },
    select: { submissionId: true },
  });
  if (ligne) revalidatePath(adminPath("fr", `contacts/messages/${ligne.submissionId}`));
  return { ok: true };
}
