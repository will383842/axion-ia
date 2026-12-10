import "server-only";

/**
 * Point d'entrée serveur UNIQUE pour inviter une personne à remplir le questionnaire privé.
 *
 * Appelé par la console (bouton « Envoyer le questionnaire ») et, depuis le chantier D10, à la
 * contresignature du contrat d'un apporteur (`verification.ts`, source `contrat_apporteur`, bloc
 * séparé, jamais bloquant, sans seconde invitation si une est déjà active).
 *
 * Règles :
 *  - le jeton (32 octets, base64url) n'est jamais stocké : seul son sha256 l'est ;
 *  - expiration à 14 jours, version du questionnaire figée à l'envoi ;
 *  - idempotent : une fois le message parti, les invitations actives plus anciennes (ni utilisées, ni
 *    révoquées) pour la même adresse et la même catégorie sont révoquées ; si l'envoi échoue, le lien
 *    précédent reste valable ;
 *  - l'e-mail part par la file `emails` ; le lien nouveau ne remplace les anciens qu'après l'accord du
 *    relais (`src/server/equipe/apres-envoi.ts`) ;
 *  - l'adresse est chiffrée (`encryptPii`) pour pouvoir « Renvoyer » ; l'empreinte sert aux recherches ;
 *  - si l'adresse correspond déjà à une fiche, l'envoi est journalisé dans `TeamMemberEvent`
 *    (sans adresse ni jeton) ; sinon la ligne d'invitation elle-même est la trace.
 */
import { prisma } from "@/lib/prisma";
import { enqueueEmail } from "@/server/queue/queues";
import { lienPageExemple } from "@/lib/equipe/page-exemple";
import { lecteurPagesExemple } from "@/server/equipe/page-exemple-serveur";
import { encryptPii, decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import {
  QUESTIONNAIRE_VERSION_COURANTE,
  estCategorieEquipe,
  type TeamCategory,
} from "@/lib/equipe/donnees";
import { genererJetonQuestionnaire, hacherJetonQuestionnaire } from "./jeton";

export const VALIDITE_INVITATION_JOURS = 14;
const JOUR_MS = 24 * 3600 * 1000;

export type SourceInvitation = "console" | "contrat_apporteur" | (string & {});

export interface DemandeInvitation {
  categorie: TeamCategory;
  email: string;
  prenom?: string;
  source: SourceInvitation;
  /** Identifiant de l'administrateur ; `systeme` pour un déclencheur automatique. */
  acteur?: string;
}

export type ResultatInvitation =
  | { ok: true; inviteId: string; remplacees: number }
  | { ok: false; raison: "categorie" | "email" | "envoi" | "apporteur" };

const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

function echapper(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function lienQuestionnaire(jeton: string): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com").replace(/\/+$/, "");
  return `${base}/fr/equipe/questionnaire/${jeton}`;
}

export function composerEmailInvitation(opts: {
  prenom?: string | null;
  lien: string;
  expireLe: Date;
  /** Fiche à l'accord v3 : aucune relecture promise (Axion-IA.com vérifie avant la mise en ligne). */
  accordV3?: boolean;
}) {
  const fin = opts.accordV3
    ? "Nos agents IA rédigent votre page, nous la vérifions avant sa mise en ligne, et vous pourrez demander une modification ou la retirer quand vous voulez."
    : "Vous pourrez relire votre page avant sa mise en ligne, et la retirer quand vous voulez.";
  const prenom = opts.prenom?.trim();
  const date = opts.expireLe.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });
  const salut = prenom ? `Bonjour ${prenom},` : "Bonjour,";
  const lignes = [
    salut,
    "Nous préparons la page qui vous présentera sur le site d'Axion-IA, avec votre accord. Pour cela, nous avons besoin de quelques réponses simples, qui prennent une dizaine de minutes.",
    `Voici votre lien personnel : ${opts.lien}`,
    `Il est valable jusqu'au ${date} et ne sert qu'une fois. ${fin}`,
    "Merci d'avance, et à très vite.",
    "L'équipe Axion-IA",
  ];
  const html =
    `<p>${echapper(salut)}</p>` +
    `<p>${echapper(lignes[1] ?? "")}</p>` +
    `<p><a href="${echapper(opts.lien)}">Répondre au questionnaire</a></p>` +
    `<p>${echapper(`Ce lien est personnel, valable jusqu'au ${date}, et ne sert qu'une fois. ${fin}`)}</p>` +
    `<p>${echapper(lignes[4] ?? "")}<br>${echapper(lignes[5] ?? "")}</p>`;
  return {
    subject: "Votre page web sur Axion-IA.com : quelques questions",
    html,
    text: lignes.join("\n\n"),
  };
}

export async function inviterCollaborateur(
  demande: DemandeInvitation,
): Promise<ResultatInvitation> {
  if (!estCategorieEquipe(demande.categorie)) return { ok: false, raison: "categorie" };
  // W8 : un seul formulaire pour les apporteurs (« Ma page web », invitation depuis leur fiche).
  if (demande.categorie === "apporteur") return { ok: false, raison: "apporteur" };
  const email = demande.email.trim().toLowerCase();
  const empreinte = EMAIL_RE.test(email) && email.length <= 254 ? hashEmailForLookup(email) : null;
  if (!empreinte) return { ok: false, raison: "email" };
  const prenom = demande.prenom?.trim().slice(0, 80) || null;
  const acteur = demande.acteur ?? "systeme";

  const jeton = genererJetonQuestionnaire();
  const maintenant = new Date();
  const expireLe = new Date(maintenant.getTime() + VALIDITE_INVITATION_JOURS * JOUR_MS);

  const { inviteId } = await prisma.$transaction(async (tx) => {
    const membre = await tx.teamMember.findFirst({
      where: { contactEmailHash: empreinte, category: demande.categorie },
      select: { id: true },
    });
    const invite = await tx.teamQuestionnaireInvite.create({
      data: {
        memberId: membre?.id ?? null,
        category: demande.categorie,
        questionnaireVersion: QUESTIONNAIRE_VERSION_COURANTE,
        tokenHash: hacherJetonQuestionnaire(jeton),
        emailHash: empreinte,
        contactEmailEnc: encryptPii(email),
        firstName: prenom,
        source: demande.source.slice(0, 30),
        expiresAt: expireLe,
        createdByAdminId: acteur,
      },
      select: { id: true, createdAt: true },
    });
    return { inviteId: invite.id };
  });

  // Page d'exemple (EXEMPLE-1) : une erreur de lecture ne bloque JAMAIS l'envoi.
  let lienExemple: string | undefined;
  try {
    lienExemple = await lienPageExemple(lecteurPagesExemple(), true);
  } catch {
    lienExemple = undefined;
  }
  const r = await enqueueEmail(
    "equipe-questionnaire-invitation",
    email,
    "fr",
    {
      ...(prenom ? { prenom } : {}),
      lien: lienQuestionnaire(jeton),
      expireLe: expireLe.toISOString(),
      inviteId,
      ...(lienExemple ? { lienExemple } : {}),
    },
    {
      entityType: "TeamQuestionnaireInvite",
      entityId: inviteId,
      jobId: `equipe-questionnaire-invitation-${inviteId}`,
    },
  ).catch(() => ({ enqueued: false as const }));
  // Un e-mail garé en validation (`retenu`) est accepté : il partira après approbation.
  if (!r.enqueued && !("retenu" in r && r.retenu)) {
    // Rien n'est parti : on retire la nouvelle ligne, et le lien précédent (s'il existe) reste valable.
    await prisma.teamQuestionnaireInvite
      .update({ where: { id: inviteId }, data: { revokedAt: new Date() } })
      .catch(() => undefined);
    return { ok: false, raison: "envoi" };
  }
  // Les invitations plus anciennes sont remplacées par le worker, après l'accord du relais.
  return { ok: true, inviteId, remplacees: 0 };
}

/** Révoque une invitation encore active (ni utilisée, ni déjà révoquée). */
export async function revoquerInvitation(inviteId: string): Promise<boolean> {
  const r = await prisma.teamQuestionnaireInvite.updateMany({
    where: { id: inviteId, usedAt: null, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return r.count === 1;
}

/** Renvoie : le lien précédent n'est jamais relisible (seul son hash existe), on en émet un neuf. */
export async function renvoyerInvitation(
  inviteId: string,
  acteur: string,
): Promise<ResultatInvitation> {
  const ancienne = await prisma.teamQuestionnaireInvite.findUnique({
    where: { id: inviteId },
    select: { category: true, contactEmailEnc: true, firstName: true, usedAt: true, source: true },
  });
  if (!ancienne || ancienne.usedAt || !ancienne.contactEmailEnc)
    return { ok: false, raison: "email" };
  let email: string | null;
  try {
    email = decryptPii(ancienne.contactEmailEnc);
  } catch {
    return { ok: false, raison: "email" };
  }
  if (!email || !isDecryptedEmailUsable(email) || !estCategorieEquipe(ancienne.category))
    return { ok: false, raison: "email" };
  return inviterCollaborateur({
    categorie: ancienne.category,
    email,
    ...(ancienne.firstName ? { prenom: ancienne.firstName } : {}),
    source: ancienne.source ?? "console",
    acteur,
  });
}
