/**
 * Invitations des COLLABORATEURS par le dirigeant (PR 1b, 2026-12-18) — côté SERVEUR.
 *
 * Décision de Will du 18/12/2026 : quand le dirigeant déclare son équipe sur la page, chaque
 * collaborateur reçoit une invitation à répondre (FACULTATIVE). ⛔ Aucun e-mail ne part sans
 * validation de Will : chaque invitation est RETENUE dans la corbeille « E-mails à valider »
 * (`exigerValidation: true`, jamais `bypassValidation`). Aucune migration : on réutilise la table
 * `questionnaires_avant_audit_courriers` (nature `invitation_collaborateur`).
 *
 * Contrat (POST `./equipe` depuis la page) :
 *   corps    `{ membre: <code du dirigeant>, decideur: true, prevenus: true,
 *               equipe: [{ prenom, nom, role, email }] }`
 *   réponse  `{ ok: true, equipe: [{ email, id: <code personnel> }] }`
 *
 * Idempotence — une seule invitation par personne, quoi qu'il arrive :
 *   · la clé du courrier `invitation-collab-<questionnaire>-<code>` est UNIQUE en base ; la
 *     réservation (`create`) précède la mise en file, et une violation (P2002) = « déjà fait » :
 *     on ne renvoie rien (rejeu, double clic, deux appels simultanés) ;
 *   · le code dépend de l'adresse (pas de la position dans la liste) : un 4e collaborateur ajouté
 *     plus tard ne déclenche que SON invitation ;
 *   · `jobId` = la clé : la file ne crée jamais deux tâches pour le même courrier ;
 *   · une mise en file en échec laisse le courrier en « echec » : AUCUN nouvel essai automatique
 *     (Will tranche depuis le journal) — c'est la même doctrine que le reste du suivi.
 * Mode essai (`?essai=1`, bouton « M'envoyer un essai ») : on valide et on rend les codes, sans
 * rien écrire ni mettre en file.
 *
 * Module léger : ni session, ni `next/headers`.
 */

import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { enqueueEmail } from "@/server/queue/queues";
import {
  codeCollaborateurPreaudit,
  codeDirigeantPreauditValide,
} from "@/server/visio/questionnaire-en-ligne/jeton";

import { lireBrouillon } from "./brouillon";
import { mentionsRgpd, OBJET_COLLABORATEUR } from "./config";
import { urlCollaborateurPreaudit } from "./liens";

/** Nombre maximal de personnes d'une liste (même plafond que les réponses du questionnaire). */
export const EQUIPE_MAX = 60;
export const NATURE_INVITATION_COLLABORATEUR = "invitation_collaborateur";
export const GABARIT_INVITATION_COLLABORATEUR = "questionnaire-avant-audit-collaborateur";

/** Clé UNIQUE du courrier d'une invitation (ne contient pas d'adresse, jamais de « : »). */
export const cleInvitationCollaborateur = (questionnaireId: string, code: string) =>
  `invitation-collab-${questionnaireId}-${code}`;

const ADRESSE = /^[^\s@<>"',;:()[\]\\]+@[^\s@<>"',;:()[\]\\]+\.[^\s@<>"',;:()[\]\\]{2,}$/;

const texteCourt = (max: number) => z.string().trim().max(max);

const Personne = z.object({
  prenom: texteCourt(80).optional().default(""),
  nom: texteCourt(80).optional().default(""),
  role: texteCourt(120).optional().default(""),
  email: z.string().trim().max(200),
});

const Corps = z.object({
  membre: z.string().max(80),
  decideur: z.unknown(),
  prevenus: z.unknown(),
  equipe: z.array(z.unknown()),
});

export type MotifRefus =
  | "illisible"
  | "code_dirigeant_invalide"
  | "decideur_requis"
  | "prevenus_requis"
  | "equipe_trop_grande"
  | "email_manquant"
  | "email_invalide"
  | "email_du_dirigeant";

export type ResultatEquipe =
  | {
      readonly ok: true;
      readonly essai: boolean;
      readonly equipe: ReadonlyArray<{ readonly email: string; readonly id: string }>;
    }
  | { readonly ok: false; readonly motif: MotifRefus };

/** Le questionnaire, tel que `lireParJeton` le rend (seuls ces champs servent ici). */
export interface QuestionnaireEquipe {
  readonly id: string;
  readonly clientId: string | null;
  readonly destinataireHash: string | null;
  readonly rencontre?: {
    readonly clientId?: string | null;
    readonly client?: { readonly raisonSociale?: string | null } | null;
  } | null;
}

interface Invite {
  readonly prenom: string;
  readonly email: string;
  readonly code: string;
}

/** Valide le corps : la liste des invités (une entrée par ligne reçue), ou le refus. PUR. */
export function validerEquipe(
  questionnaireId: string,
  corps: unknown,
):
  | { ok: true; invites: ReadonlyArray<Invite & { emailRendu: string }> }
  | { ok: false; motif: MotifRefus } {
  const brut = typeof corps === "string" ? parseJson(corps) : corps;
  const c = Corps.safeParse(brut);
  if (!c.success) return { ok: false, motif: "illisible" };
  if (!codeDirigeantPreauditValide(questionnaireId, c.data.membre)) {
    return { ok: false, motif: "code_dirigeant_invalide" };
  }
  if (c.data.decideur !== true) return { ok: false, motif: "decideur_requis" };
  if (c.data.prevenus !== true) return { ok: false, motif: "prevenus_requis" };
  if (c.data.equipe.length > EQUIPE_MAX) return { ok: false, motif: "equipe_trop_grande" };
  const invites: Array<Invite & { emailRendu: string }> = [];
  for (const brutPersonne of c.data.equipe) {
    const p = Personne.safeParse(brutPersonne);
    if (!p.success) {
      const vide =
        typeof brutPersonne !== "object" ||
        brutPersonne === null ||
        typeof (brutPersonne as { email?: unknown }).email !== "string" ||
        (brutPersonne as { email: string }).email.trim() === "";
      return { ok: false, motif: vide ? "email_manquant" : "illisible" };
    }
    if (p.data.email === "") return { ok: false, motif: "email_manquant" };
    if (!ADRESSE.test(p.data.email)) return { ok: false, motif: "email_invalide" };
    const email = p.data.email.toLowerCase();
    const code = codeCollaborateurPreaudit(questionnaireId, email);
    if (code === null) return { ok: false, motif: "illisible" };
    invites.push({ prenom: p.data.prenom, email, code, emailRendu: p.data.email });
  }
  return { ok: true, invites };
}

function parseJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

const estP2002 = (e: unknown): boolean =>
  typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2002";

/** Le prénom et le nom du dirigeant, lus dans SON brouillon (consenti) ; vide si introuvable. */
async function nomDuDirigeant(questionnaireId: string): Promise<string> {
  try {
    const b = await lireBrouillon(questionnaireId, { mode: "main", membre: "" });
    if (b === null) return "";
    const o = JSON.parse(b.brouillon) as { data?: Record<string, unknown> } | null;
    const lire = (k: string) => {
      const v = o?.data?.[k];
      return typeof v === "string" ? v.trim().slice(0, 100) : "";
    };
    return `${lire("contact_prenom")} ${lire("contact_nom")}`.trim();
  } catch {
    return "";
  }
}

/**
 * Traite la liste. `corps` : le JSON reçu (déjà plafonné par la route). `essai` : rien n'est écrit.
 * Ne LÈVE pas pour une panne de file : l'invitation concernée passe en « echec ».
 */
export async function inviterCollaborateurs(args: {
  readonly questionnaire: QuestionnaireEquipe;
  readonly corps: unknown;
  readonly essai: boolean;
}): Promise<ResultatEquipe> {
  const q = args.questionnaire;
  const v = validerEquipe(q.id, args.corps);
  if (!v.ok) return v;
  if (
    q.destinataireHash !== null &&
    v.invites.some((i) => hashEmailForLookup(i.email) === q.destinataireHash)
  ) {
    return { ok: false, motif: "email_du_dirigeant" };
  }
  const reponse = v.invites.map((i) => ({ email: i.emailRendu, id: i.code }));
  if (args.essai || v.invites.length === 0) return { ok: true, essai: args.essai, equipe: reponse };

  // Une personne listée deux fois n'est invitée qu'une fois.
  const parCode = new Map<string, Invite>();
  for (const i of v.invites) if (!parCode.has(i.code)) parCode.set(i.code, i);

  const societe = (q.rencontre?.client?.raisonSociale ?? "").trim().slice(0, 120);
  const dirigeant = await nomDuDirigeant(q.id);
  const rgpd = mentionsRgpd();
  const clientId = q.rencontre?.clientId ?? q.clientId ?? null;

  // Séquentiel : au plus 60 personnes, et l'ordre rend le journal lisible.
  for (const i of parCode.values()) {
    const lien = urlCollaborateurPreaudit(q.id, i.email);
    const cle = cleInvitationCollaborateur(q.id, i.code);
    const maintenant = new Date();
    // 1. Réservation AVANT la mise en file : la clé unique départage les appels simultanés.
    try {
      await prisma.questionnaireAvantAuditCourrier.create({
        data: {
          cle,
          questionnaireId: q.id,
          nature: NATURE_INVITATION_COLLABORATEUR,
          canal: "email",
          statut: "en_cours",
          prevuLe: maintenant,
          prisLe: maintenant,
          tentatives: 1,
          destinataireHash: hashEmailForLookup(i.email),
          jobId: cle,
        },
      });
    } catch (e) {
      if (estP2002(e)) continue; // déjà fait : on ne renvoie rien
      throw e;
    }
    // 2. Mise en file — RETENUE en corbeille, jamais envoyée sans le clic de Will.
    let statut: "retenu" | "envoye" | "echec" = "echec";
    let motif: string | null = "mise en file impossible";
    if (lien === null) {
      motif = "lien impossible (secret absent)";
    } else {
      try {
        const r = await enqueueEmail(
          GABARIT_INVITATION_COLLABORATEUR,
          i.email,
          "fr",
          {
            prenom: i.prenom,
            dirigeant,
            societe,
            lien,
            contactRgpd: rgpd.contact,
            conservation: rgpd.conservation,
          },
          {
            exigerValidation: true,
            jobId: cle,
            entityType: "QuestionnaireAvantAudit",
            entityId: q.id,
            clientId,
            sujet: OBJET_COLLABORATEUR,
          },
        );
        if (r.garePourValidation === true) {
          statut = "retenu";
          motif = "retenu en corbeille";
        } else if (r.enqueued) {
          statut = "envoye";
          motif = null;
        } else if (r.retenu !== undefined) {
          statut = "retenu";
          motif = `adresse retenue (${r.retenu})`;
        } else if (r.essaiBloque === true) {
          statut = "retenu";
          motif = "session d'essai : adresse hors liste blanche";
        } else if (r.corbeilleIndisponible === true) {
          motif = "corbeille indisponible";
        }
      } catch {
        motif = "mise en file en erreur";
      }
    }
    // Jamais de nouvel essai automatique : le courrier reste « echec » (visible dans le journal).
    try {
      await prisma.questionnaireAvantAuditCourrier.update({
        where: { cle },
        data: { statut, motif, ...(statut === "envoye" ? { faitLe: new Date() } : {}) },
      });
    } catch {
      console.warn("[questionnaire-preaudit] statut d'une invitation non écrit");
    }
  }
  return { ok: true, essai: false, equipe: reponse };
}
