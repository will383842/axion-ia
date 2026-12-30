// Tool `capturer_lead` (T-17, ADR-CB-09) — crée un Submission, IDEMPOTENT.
//
// Consentement RGPD explicite REQUIS. Idempotence via chat_action_idempotency
// (cle = sha256(conversationId + "capturer_lead" + payload)) → un retry ne crée
// jamais de doublon. Le lead porte `source = "chatbot"` (D-LEAD-SOURCE, T-01) →
// filtrable en console admin.

import { createHash } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { syncFormSubmissionToCrm } from "@/server/crm-sync";
import { notifyApresReponse } from "@/server/notifications/apres-reponse";
import { enqueueEmail } from "@/server/queue/queues";
import { Prisma } from "../../../../prisma/generated/client";
import type { ToolContext } from "@/server/chatbot/tools/rechercher-offres";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";

/**
 * Notifie l'équipe d'un NOUVEAU lead chatbot (best-effort, fail-soft — ne fait
 * jamais échouer la capture).
 *
 * Décision Will 15/10 : un lead chatbot est un CLIENT. Il quitte le
 * `sendTelegram` legacy (→ `MONITORING_ALERT`, silencieux, noyé dans 🔔 Système)
 * pour une catégorie typée du salon « Clients », qui porte tout le détail.
 */
function notifyNewLead(
  input: CapturerLeadInput,
  submissionId: string,
  dedupKey: string = submissionId,
): void {
  // Après la réponse (`after`) : la réponse du bot n'attend pas Telegram
  // (relecture PR 1553).
  notifyApresReponse(
    {
      category: "CHATBOT_LEAD_CAPTURED",
      payload: {
        submissionId,
        contactName: input.nom,
        contactEmail: input.email,
        ...(input.telephone ? { contactPhone: input.telephone } : {}),
        ...(input.structure ? { companyName: input.structure } : {}),
        message: input.besoin_resume,
        submittedAt: new Date().toISOString(),
      },
      dedupKey,
    },
    "capturer_lead",
  );
}

export const CapturerLeadInputSchema = z
  .object({
    nom: z.string().min(1).max(255),
    email: z.string().email(),
    telephone: z.string().max(30).optional(),
    structure: z.string().max(255).optional(),
    besoin_resume: z.string().min(1).max(2000),
    /** Consentement RGPD explicite — DOIT être true. */
    consentement_rgpd: z.literal(true),
  })
  .strict();

export type CapturerLeadInput = z.infer<typeof CapturerLeadInputSchema>;

export interface CapturerLeadResult {
  readonly submissionId: string;
  /** true si le lead existait déjà (retry idempotent, pas de doublon créé). */
  readonly idempotent: boolean;
}

/** Clé d'idempotence déterministe pour une action de capture de lead. */
function idempotencyKey(conversationId: string, input: CapturerLeadInput): string {
  const payload = JSON.stringify({
    nom: input.nom,
    email: input.email.toLowerCase(),
    besoin: input.besoin_resume,
  });
  return createHash("sha256")
    .update(`${conversationId}:capturer_lead:${payload}`)
    .digest("hex")
    .slice(0, 64);
}

/** Deux envois d'une même conversation, à moins de cinq minutes, sont UN lead. */
const FENETRE_MEME_LEAD_MS = 5 * 60 * 1000;

/** Structure écrite quand le visiteur n'en donne pas (colonne obligatoire). */
const SANS_STRUCTURE = "Via chatbot";

interface LeadExistant {
  id: string;
  companyName: string;
  contactName: string;
  contactPhone: string | null;
  details: unknown;
}

const memeTexte = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** `ancien` s'il dit déjà `neuf` ; sinon les deux : une valeur remplie n'est jamais écrasée. */
function reunir(ancien: string, neuf: string | undefined, separateur = " / "): string {
  if (!neuf || ancien.split(separateur).some((v) => memeTexte(v, neuf))) return ancien;
  // Un texte qui contient lui-même le séparateur (deux paragraphes) n'est jamais un morceau seul.
  const borne = (t: string) => `${separateur}${t.trim().toLowerCase()}${separateur}`;
  if (borne(ancien).includes(borne(neuf))) return ancien;
  return ancien.trim() ? `${ancien}${separateur}${neuf}` : neuf;
}

/**
 * Ajoute au lead ce que ce second envoi apporte de plus. Rend le lead complet à annoncer à
 * l'équipe, ou `null` s'il n'apporte rien.
 */
async function completerLead(
  tx: Prisma.TransactionClient,
  lead: LeadExistant,
  input: CapturerLeadInput,
): Promise<CapturerLeadInput | null> {
  const details =
    lead.details && typeof lead.details === "object" && !Array.isArray(lead.details)
      ? (lead.details as Record<string, unknown>)
      : {};
  const avant = {
    nom: decryptPii(lead.contactName) ?? "",
    telephone: decryptPii(lead.contactPhone) ?? "",
    structure: lead.companyName === SANS_STRUCTURE ? "" : lead.companyName,
    besoin: typeof details["besoin"] === "string" ? details["besoin"] : "",
  };
  const apres = {
    nom: reunir(avant.nom, input.nom),
    telephone: reunir(avant.telephone, input.telephone),
    // Colonne limitée à 255 caractères : une seconde structure qui n'y tient pas va dans le besoin.
    structure: reunir(avant.structure, input.structure),
    besoin: reunir(avant.besoin, input.besoin_resume, "\n\n"),
  };
  if (apres.structure.length > 255) {
    apres.structure = avant.structure;
    apres.besoin = reunir(apres.besoin, input.structure, "\n\n");
  }
  if ((Object.keys(avant) as Array<keyof typeof avant>).every((k) => avant[k] === apres[k])) {
    return null;
  }
  await tx.submission.update({
    where: { id: lead.id },
    data: {
      contactName: encryptPii(apres.nom),
      ...(apres.telephone ? { contactPhone: encryptPii(apres.telephone) } : {}),
      companyName: apres.structure || SANS_STRUCTURE,
      details: { ...details, besoin: apres.besoin } as Prisma.InputJsonObject,
    },
  });
  if (avant.telephone !== apres.telephone || avant.structure !== apres.structure) {
    await syncFormSubmissionToCrm({
      tx,
      subjectRef: `site:submission:${lead.id}`,
      formType: "autre",
      sourceSlug: "chatbot",
      person: {
        email: input.email,
        fullName: avant.nom || input.nom,
        phone: input.telephone ?? (avant.telephone || null),
      },
      ...(apres.structure ? { company: { name: apres.structure } } : {}),
      payload: { canal: "chatbot" },
    });
  }
  return {
    ...input,
    nom: apres.nom,
    ...(apres.telephone ? { telephone: apres.telephone } : {}),
    ...(apres.structure ? { structure: apres.structure } : {}),
    besoin_resume: apres.besoin,
  };
}

/**
 * Crée (ou retrouve) un lead. Idempotent par conversation+payload. Le tool
 * requiert un `conversationId` dans le contexte (sinon l'idempotence est
 * impossible → on refuse pour éviter les doublons).
 */
export async function capturerLead(
  rawInput: unknown,
  ctx: ToolContext,
): Promise<CapturerLeadResult> {
  const input = CapturerLeadInputSchema.parse(rawInput);
  if (!ctx.conversationId) {
    throw new Error("[capturer_lead] conversationId requis (idempotence).");
  }
  const conversationId = ctx.conversationId;
  const key = idempotencyKey(conversationId, input);

  // Idempotence rapide : si la clé est déjà mémorisée (appel antérieur terminé),
  // on renvoie le résultat sans rien créer.
  const memoized = await readMemoizedSubmission(key);
  if (memoized && !input.telephone && !input.structure) {
    await reprendreSuites(key, input, memoized);
    return { submissionId: memoized, idempotent: true };
  }

  // Création RÉELLEMENT atomique : Submission + clé d'idempotence dans UNE
  // transaction. La clé `chat_action_idempotency.cle` (PK) sert de verrou de
  // concurrence — un `create` (pas `upsert`) sur cle conflicte (P2002) si une
  // requête concurrente same-key a déjà committé. Conséquences :
  //  - crash partiel → la transaction rollback → jamais de Submission orpheline ;
  //  - course concurrente → le perdant rollback (Submission incluse) → 0 doublon,
  //    puis relit le résultat du gagnant ci-dessous.
  // Un verrou par conversation met en file les envois simultanés : le second voit le lead du
  // premier, et le complète au lieu d'en créer un autre.
  let result: CapturerLeadResult;
  let complet: CapturerLeadInput | null = null;
  try {
    result = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`chatbot-lead:${conversationId}`}))`;
      const memo = await tx.chatActionIdempotency.findUnique({ where: { cle: key } });
      const dejaCree = lireMemo(memo?.resultat);
      const conversation = dejaCree
        ? null
        : await tx.chatConversation.findUnique({
            where: { id: conversationId },
            select: { submissionId: true },
          });
      const idLead = dejaCree ?? conversation?.submissionId;
      // Jamais un lead effacé (son empreinte d'adresse est vide), à la corbeille, ou d'une autre
      // personne qui aurait pris la suite sur le même poste.
      const lead = idLead
        ? await tx.submission.findFirst({
            where: {
              id: idLead,
              deletedAt: null,
              contactEmailHash: hashEmailForLookup(input.email),
              ...(dejaCree
                ? {}
                : { submittedAt: { gte: new Date(Date.now() - FENETRE_MEME_LEAD_MS) } }),
            },
            select: {
              id: true,
              companyName: true,
              contactName: true,
              contactPhone: true,
              details: true,
            },
          })
        : null;
      if (lead) complet = await completerLead(tx, lead, input);
      if (lead && !dejaCree) {
        await tx.chatActionIdempotency.create({
          data: { cle: key, resultat: { submissionId: lead.id } },
        });
      }
      const existant = dejaCree ?? lead?.id;
      if (existant) return { submissionId: existant, idempotent: true };

      // 🔴 PII CHIFFRÉ AU REPOS (2026-08-18). Ces trois champs partaient EN
      // CLAIR : `capturer_lead` était le dernier point de capture du site à
      // écrire une identité lisible dans `submissions`, alors que le formulaire
      // unifié chiffre depuis 2026-07-01 et que `contact_name` / `contact_phone`
      // sont en `@db.Text` précisément pour recevoir du `enc:v1:`.
      //
      // Deux précisions qui comptent :
      //  · `encryptPii` est IDEMPOTENT et NO-OP sans `PII_ENCRYPTION_KEY` — les
      //    lignes déjà écrites en clair restent lisibles (`decryptPii` renvoie
      //    telle quelle toute valeur sans préfixe `enc:v1:`), donc AUCUNE
      //    reprise de données n'est nécessaire ;
      //  · `contactEmailHash` reste calculé sur l'adresse EN CLAIR. C'est lui,
      //    et lui seul, qui rend une personne retrouvable (art. 15 / 17) : l'IV
      //    du chiffrement est aléatoire, donc aucune égalité SQL n'est possible
      //    sur `contact_email`.
      const submission = await tx.submission.create({
        data: {
          type: "contact",
          locale: "fr",
          companyName: input.structure ?? SANS_STRUCTURE,
          contactName: encryptPii(input.nom),
          contactEmail: encryptPii(input.email),
          contactEmailHash: hashEmailForLookup(input.email),
          ...(input.telephone ? { contactPhone: encryptPii(input.telephone) } : {}),
          details: { besoin: input.besoin_resume, canal: "chatbot", consentementRgpd: true },
          source: "chatbot",
          ...(ctx.ipHash ? { ipHash: ctx.ipHash } : {}),
        },
        select: { id: true },
      });

      await tx.chatActionIdempotency.create({
        data: { cle: key, resultat: { submissionId: submission.id } },
      });

      // Backlink conversation → lead : indispensable pour rattacher la conversation
      // à la personne (RGPD export/erase art. 15/17 retrouvent les conversations
      // via ce submissionId).
      await tx.chatConversation.update({
        where: { id: conversationId },
        data: { submissionId: submission.id },
      });

      // Synchro CRM (lot L2) — ici, et ICI SEULEMENT, l'outbox est écrite DANS
      // la transaction métier : c'est le seul point de capture du site qui en
      // ouvre déjà une. On y gagne la garantie « si le lead existe, l'événement
      // existe » sans rien changer au risque. Ailleurs, l'écriture est
      // post-commit pour qu'un échec de synchro ne puisse jamais faire
      // rollback un lead.
      await syncFormSubmissionToCrm({
        tx,
        subjectRef: `site:submission:${submission.id}`,
        formType: "autre",
        sourceSlug: "chatbot",
        person: { email: input.email, fullName: input.nom, phone: input.telephone ?? null },
        ...(input.structure ? { company: { name: input.structure } } : {}),
        payload: { canal: "chatbot" },
      });

      return { submissionId: submission.id, idempotent: false };
    });
  } catch (err) {
    // Conflit unique sur la clé d'idempotence = un appel concurrent a gagné la
    // course et committé. Notre transaction (Submission comprise) a rollback :
    // aucun doublon. On renvoie le résultat mémorisé par le gagnant.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const winner = await readMemoizedSubmission(key);
      if (winner) return { submissionId: winner, idempotent: true };
    }
    throw err;
  }

  // Notification équipe sur NOUVEAU lead uniquement (jamais sur un retry
  // idempotent → pas de double-ping). Fail-soft : n'impacte pas le résultat.
  if (!result.idempotent) {
    await prevenir(key, input, result.submissionId);
  } else if (complet) {
    // Le second envoi apporte quelque chose : l'équipe reçoit le lead complet, une fois par contenu.
    const contenu = createHash("sha256").update(JSON.stringify(complet)).digest("hex");
    notifyNewLead(complet, result.submissionId, `${result.submissionId}:${contenu.slice(0, 16)}`);
    // L'alerte vient de partir complète : un rejeu de ce second envoi ne doit pas en refaire une.
    await confirmer(key, input, result.submissionId);
  } else {
    await reprendreSuites(key, input, result.submissionId);
  }
  return result;
}

/**
 * Alerte à l'équipe et confirmation au visiteur (2026-08-13 : il laissait son adresse dans une
 * fenêtre de discussion qu'il allait fermer, et ne recevait rien). Chacune porte un identifiant
 * tiré du lead : rejouée, elle ne part pas une seconde fois. La trace `suitesFaites` dit qu'il n'y
 * a plus rien à reprendre.
 */
async function prevenir(
  key: string,
  input: CapturerLeadInput,
  submissionId: string,
): Promise<void> {
  notifyNewLead(input, submissionId);
  await confirmer(key, input, submissionId);
}

/** L'e-mail au visiteur (un seul par lead), puis la trace « suites faites ». */
async function confirmer(
  key: string,
  input: CapturerLeadInput,
  submissionId: string,
): Promise<void> {
  try {
    await enqueueEmail(
      "chatbot-demande-transmise",
      input.email,
      "fr",
      {
        contexte: "rappel",
        ...(input.besoin_resume ? { extrait: input.besoin_resume.slice(0, 200) } : {}),
      },
      { jobId: `chatbot-lead-${submissionId}` },
    );
    await prisma.chatActionIdempotency.update({
      where: { cle: key },
      data: { resultat: { submissionId, suitesFaites: true } },
    });
  } catch (err) {
    console.warn("[capturer_lead] confirmation e-mail échouée:", err);
  }
}

/**
 * Panne entre l'enregistrement du lead et ses suites : le nouvel essai les fait partir. Seulement
 * dans la fenêtre où l'alerte est protégée du doublon ; un rejeu plus tardif n'envoie RIEN.
 */
async function reprendreSuites(
  key: string,
  input: CapturerLeadInput,
  submissionId: string,
): Promise<void> {
  const memo = await prisma.chatActionIdempotency.findUnique({ where: { cle: key } });
  const faites = (memo?.resultat as { suitesFaites?: unknown } | null)?.suitesFaites === true;
  if (!memo?.createdAt || faites) return;
  if (Date.now() - memo.createdAt.getTime() > FENETRE_MEME_LEAD_MS) return;
  await prevenir(key, input, submissionId);
}

/** Relit l'id de Submission mémorisé pour une clé d'idempotence, ou null. */
async function readMemoizedSubmission(key: string): Promise<string | null> {
  const existing = await prisma.chatActionIdempotency.findUnique({ where: { cle: key } });
  return lireMemo(existing?.resultat);
}

function lireMemo(resultat: unknown): string | null {
  return (resultat as { submissionId?: string } | null | undefined)?.submissionId ?? null;
}
