/**
 * [B3a2] Inviter une personne à créer sa page (e-mail #1, rappels #2) ou lui demander le nouvel accord (#5).
 *
 * Volontairement SANS `server-only` ni `next/*` : le worker réutilisera ces règles (B3b). Aucun envoi groupé ; l'opposition
 * aux sollicitations n'est pas lue ici : `envoyer` → `enqueueEmail` → verdict d'envoi s'en charge.
 */
import { decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import {
  CLES_EQUIPE,
  interrupteurEquipeActif,
  lireInterrupteursEquipe,
} from "@/server/equipe/interrupteurs";
import { estTableAbsente } from "@/lib/commercial-application/reponse-entrante";

import { envoyerEmailInvitationPage, type ResultatEnvoi } from "./envois";
import { eligibiliteAccordV2, eligibiliteInvitationPage } from "./page-equipe-eligibilite";

import type { MotifSansInvitation } from "./page-equipe-invitation-motifs";

export type { MotifSansInvitation };

export { eligibiliteAccordV2, eligibiliteInvitationPage } from "./page-equipe-eligibilite";
export type { Eligibilite } from "./page-equipe-eligibilite";

/** AAAAMMJJ, jour de Paris (au plus une sollicitation par jour et par personne). */
function jourParisCompact(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(d)
    .replaceAll("-", "");
}

export function jobIdInvitationPage(e: {
  apporteurId: string;
  variante: "invitation" | "accord_v2";
  rappel: 0 | 1 | 2;
  maintenant: Date;
  /**
   * Chemin AUTOMATIQUE (contresignature, filet quotidien) : seul à porter la clé sans date.
   * Console et envoi groupé gardent la clé datée : un renvoi le lendemain reste possible
   * (BullMQ garde 7 jours un job terminé, une clé fixe ferait ignorer le renvoi en silence).
   */
  automatique?: boolean;
}): string {
  // Rang 0 automatique : clé SANS date. L'enfilage à la contresignature et le filet quotidien produisent la
  // même clé, donc le second est rejeté (une seule invitation par personne, même passée minuit).
  if (e.automatique === true && e.variante === "invitation" && e.rappel === 0) {
    return `apporteur-page-invitation-${e.apporteurId}-r0-contresignature`;
  }
  const jour = jourParisCompact(e.maintenant);
  return e.variante === "accord_v2"
    ? `apporteur-page-invitation-${e.apporteurId}-accord-${jour}`
    : `apporteur-page-invitation-${e.apporteurId}-r${e.rappel}-${jour}`;
}

export async function envoyerInvitationPage(e: {
  apporteurId: string;
  variante: "invitation" | "accord_v2";
  rappel: 0 | 1 | 2;
  maintenant: Date;
  /** Différé (ms) avant l'envoi (étalement des envois automatiques). */
  delaiMs?: number;
  /** Chemin automatique (contresignature, filet) : clé de rang 0 sans date. Absent = console ou groupe. */
  automatique?: boolean;
}): Promise<{ resultat: ResultatEnvoi; jobId: string } | MotifSansInvitation> {
  const eligible =
    e.variante === "accord_v2"
      ? await eligibiliteAccordV2(e.apporteurId)
      : await eligibiliteInvitationPage(e.apporteurId);
  if (!eligible.ok) return eligible.motif;

  const a = await prisma.apporteurReseau.findUnique({
    where: { id: e.apporteurId },
    select: { email: true, prenom: true },
  });
  const destinataire = a ? decryptPii(a.email) : null;
  if (!a || !destinataire || !isDecryptedEmailUsable(destinataire)) return "sans_adresse";

  const jobId = jobIdInvitationPage(e);
  const resultat = await envoyerEmailInvitationPage({
    apporteurId: e.apporteurId,
    destinataire,
    prenom: decryptPii(a.prenom) || "",
    variante: e.variante,
    rappel: e.rappel,
    jobId,
    ...(e.delaiMs && e.delaiMs > 0 ? { delaiMs: e.delaiMs } : {}),
  });
  return { resultat, jobId };
}

/** [B3b] L'invitation automatique est-elle allumée (date d'allumage valide comprise) ? Éteint au moindre doute. */
export async function invitationAutoActive(): Promise<boolean> {
  return interrupteurEquipeActif(CLES_EQUIPE.invitationAuto);
}

/** L'invitation part 15 minutes après la contresignature (était 48 h, par le seul passage quotidien). */
export const DELAI_INVITATION_APRES_CONTRESIGNATURE_MS = 15 * 60 * 1000;
/** Au plus dix invitations par passage ; une toutes les 6 minutes (40 par heure : débit commun du site). */
const MAX_PAR_PASSAGE = 10;
const ECART_ENVOIS_MS = 6 * 60 * 1000;

/** Écrit la ligne d'un rang (0 invitation, 1 et 2 rappels). Une ligne déjà là pour ce `jobId` n'est pas une erreur. */
export async function noterInvitationRang(l: {
  apporteurId: string;
  rang: 0 | 1 | 2;
  variante: "invitation" | "accord_v2";
  source: "auto" | "console" | "groupe";
  jobId: string;
  resultat: string;
  enfileeAt: Date;
  parId: string;
}): Promise<void> {
  try {
    await prisma.teamPageInvitation.create({
      data: {
        apporteurId: l.apporteurId,
        rang: l.rang,
        variante: l.variante,
        source: l.source,
        jobId: l.jobId,
        resultat: l.resultat,
        enfileeAt: l.enfileeAt,
        parId: l.parId,
      },
    });
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    if (code === "P2002" || estTableAbsente(e)) return;
    throw e;
  }
}

export const noterInvitationRang0 = (l: Omit<Parameters<typeof noterInvitationRang>[0], "rang">) =>
  noterInvitationRang({ ...l, rang: 0 });

/**
 * [B3b] Étape du passage quotidien, FILET de `programmerInvitationPageApresContresignature` (rattrape un enfilage
 * raté) : l'invitation #1 part au plus tôt 15 minutes après la contresignature, seulement pour un
 * contrat contresigné APRÈS la date d'allumage de `equipe.invitation_auto` (aucune invitation rétroactive).
 * Une seule fois par personne (ligne de rang 0, même pour une opposition), dix par passage au plus.
 * Une exclusion (préavis, refus, page demandée, brouillon…) n'écrit rien : elle est relue au passage suivant.
 */
export async function passerInvitationsAutomatiques(
  maintenant: Date,
): Promise<{ envoyees: number; ecartees: Record<string, number> }> {
  const bilan = { envoyees: 0, ecartees: {} as Record<string, number> };
  const etat = (await lireInterrupteursEquipe([CLES_EQUIPE.invitationAuto]))[
    CLES_EQUIPE.invitationAuto
  ];
  if (!etat.actif || !etat.depuis) return bilan;

  try {
    const candidats = await prisma.apporteurReseau.findMany({
      where: {
        statut: "signe",
        resilieAt: null,
        signeParSocieteAt: {
          gte: etat.depuis,
          lte: new Date(maintenant.getTime() - DELAI_INVITATION_APRES_CONTRESIGNATURE_MS),
        },
      },
      orderBy: { signeParSocieteAt: "asc" },
      select: { id: true },
    });
    if (candidats.length === 0) return bilan;
    const deja = await prisma.teamPageInvitation.findMany({
      where: { apporteurId: { in: candidats.map((c) => c.id) }, rang: 0 },
      select: { apporteurId: true },
    });
    const dejaInvites = new Set(deja.map((l) => l.apporteurId));

    let i = 0;
    for (const c of candidats) {
      if (i >= MAX_PAR_PASSAGE) break;
      if (dejaInvites.has(c.id)) continue;
      const r = await envoyerInvitationPage({
        apporteurId: c.id,
        variante: "invitation",
        rappel: 0,
        maintenant,
        delaiMs: i * ECART_ENVOIS_MS,
        automatique: true,
      });
      if (typeof r === "string") {
        bilan.ecartees[r] = (bilan.ecartees[r] ?? 0) + 1;
        continue;
      }
      await noterInvitationRang0({
        apporteurId: c.id,
        variante: "invitation",
        source: "auto",
        jobId: r.jobId,
        resultat: r.resultat,
        enfileeAt: maintenant,
        parId: "systeme",
      });
      if (r.resultat === "envoye") bilan.envoyees += 1;
      i += 1;
    }
  } catch (e) {
    // Table pas encore posée (M1b non déployée) : rien à faire, sans bruit.
    if (estTableAbsente(e)) return { envoyees: 0, ecartees: {} };
    throw e;
  }
  return bilan;
}

export type ResultatProgrammation =
  | { statut: "programmee"; jobId: string; partiraA: Date }
  | {
      statut: "ignoree";
      raison: "eteint" | "avant_allumage" | "deja" | "sans_signature" | MotifSansInvitation;
    };

/**
 * Appelée à la contresignature (jumeau de `demanderAvisApresContresignature`) : enfile l'invitation #1 avec un
 * délai de 15 minutes. Même interrupteur que le filet quotidien (`equipe.invitation_auto`) et même règle : aucune
 * invitation pour un contrat contresigné avant la date d'allumage. Une exclusion n'écrit rien (le filet relit).
 * La ligne de rang 0 est écrite à l'enfilage (pas au départ) : le filet quotidien ne peut plus doubler l'envoi.
 * L'éligibilité est relue au départ par le worker (`relecture-au-depart.ts`). Ne lève jamais pour l'appelant
 * hors erreur de base : l'appelant l'enveloppe dans un try/catch.
 */
export async function programmerInvitationPageApresContresignature(
  apporteurId: string,
  maintenant: Date,
): Promise<ResultatProgrammation> {
  const etat = (await lireInterrupteursEquipe([CLES_EQUIPE.invitationAuto]))[
    CLES_EQUIPE.invitationAuto
  ];
  if (!etat.actif || !etat.depuis) return { statut: "ignoree", raison: "eteint" };
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { signeParSocieteAt: true },
  });
  if (!a?.signeParSocieteAt) return { statut: "ignoree", raison: "sans_signature" };
  if (a.signeParSocieteAt.getTime() < etat.depuis.getTime()) {
    return { statut: "ignoree", raison: "avant_allumage" };
  }
  try {
    const deja = await prisma.teamPageInvitation.findFirst({
      where: { apporteurId, rang: 0 },
      select: { id: true },
    });
    if (deja) return { statut: "ignoree", raison: "deja" };
  } catch (e) {
    if (estTableAbsente(e)) return { statut: "ignoree", raison: "eteint" };
    throw e;
  }
  const r = await envoyerInvitationPage({
    apporteurId,
    variante: "invitation",
    rappel: 0,
    maintenant,
    delaiMs: DELAI_INVITATION_APRES_CONTRESIGNATURE_MS,
    automatique: true,
  });
  if (typeof r === "string") return { statut: "ignoree", raison: r };
  const partiraA = new Date(maintenant.getTime() + DELAI_INVITATION_APRES_CONTRESIGNATURE_MS);
  await noterInvitationRang0({
    apporteurId,
    variante: "invitation",
    source: "auto",
    jobId: r.jobId,
    resultat: r.resultat,
    // Sémantique mixte de `enfileeAt` (rang 0) : ici = DATE DE DÉPART PRÉVUE (contresignature + 15 min),
    // pas l'instant de l'enfilage ; console, groupe et filet y mettent `maintenant`. Les rappels
    // J+5 / J+12 se comptent depuis cette colonne, donc depuis l'ENVOI, pas depuis la contresignature.
    enfileeAt: partiraA,
    parId: "systeme",
  });
  return { statut: "programmee", jobId: r.jobId, partiraA };
}

const JOUR_MS = 24 * 60 * 60 * 1000;
/** Premier rappel 5 jours après l'invitation, dernier 12 jours après : puis plus rien (W8). */
const RAPPEL_1_APRES_MS = 5 * JOUR_MS;
const RAPPEL_2_APRES_MS = 12 * JOUR_MS;

/**
 * [B4] Étape du passage quotidien : deux rappels au plus (J+5, J+12 après l'invitation), puis plus rien.
 * Un rappel ne part que si l'invitation de rang 0 est réellement partie (journal d'e-mail « sent », lu par le `job_id`
 * de sa ligne). Invitation manuelle (`console`) ou automatique : mêmes rappels ; invitation de V1a sans ligne : aucun.
 * Les exclusions sont celles d'`eligibiliteInvitationPage` (préavis, refus, page demandée, brouillon…) ; une exclusion
 * n'écrit rien. Un seul rang par personne et par passage : jamais deux sollicitations le même jour.
 * Rattrapage tardif : sans ligne de rang 1 et passé J+12, c'est le rappel 1 qui part (le 2 attend un autre jour).
 */
export async function passerRappelsInvitation(
  maintenant: Date,
): Promise<{ envoyes: number; ecartees: Record<string, number> }> {
  const bilan = { envoyes: 0, ecartees: {} as Record<string, number> };
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.rappels))) return bilan;

  try {
    const lignes = await prisma.teamPageInvitation.findMany({
      where: { variante: "invitation", rang: { in: [0, 1, 2] } },
      orderBy: { enfileeAt: "asc" },
      select: { apporteurId: true, rang: true, jobId: true, enfileeAt: true },
    });
    const parPersonne = new Map<string, Map<number, (typeof lignes)[number]>>();
    for (const l of lignes) {
      const rangs = parPersonne.get(l.apporteurId) ?? new Map();
      rangs.set(l.rang, l);
      parPersonne.set(l.apporteurId, rangs);
    }

    const aEnvoyer: { apporteurId: string; rappel: 1 | 2; jobIdRang0: string }[] = [];
    for (const [apporteurId, rangs] of parPersonne) {
      const r0 = rangs.get(0);
      if (!r0 || rangs.has(2)) continue;
      const age = maintenant.getTime() - r0.enfileeAt.getTime();
      if (!rangs.has(1)) {
        if (age >= RAPPEL_1_APRES_MS)
          aEnvoyer.push({ apporteurId, rappel: 1, jobIdRang0: r0.jobId });
      } else if (age >= RAPPEL_2_APRES_MS) {
        aEnvoyer.push({ apporteurId, rappel: 2, jobIdRang0: r0.jobId });
      }
    }
    if (aEnvoyer.length === 0) return bilan;

    const parties = await prisma.emailLog.findMany({
      where: { jobId: { in: aEnvoyer.map((c) => c.jobIdRang0) }, status: "sent" },
      select: { jobId: true },
    });
    const jobsPartis = new Set(parties.map((p) => p.jobId));

    let i = 0;
    for (const c of aEnvoyer) {
      if (i >= MAX_PAR_PASSAGE) break;
      if (!jobsPartis.has(c.jobIdRang0)) continue;
      const r = await envoyerInvitationPage({
        apporteurId: c.apporteurId,
        variante: "invitation",
        rappel: c.rappel,
        maintenant,
        delaiMs: i * ECART_ENVOIS_MS,
      });
      if (typeof r === "string") {
        bilan.ecartees[r] = (bilan.ecartees[r] ?? 0) + 1;
        continue;
      }
      await noterInvitationRang({
        apporteurId: c.apporteurId,
        rang: c.rappel,
        variante: "invitation",
        source: "auto",
        jobId: r.jobId,
        resultat: r.resultat,
        enfileeAt: maintenant,
        parId: "systeme",
      });
      if (r.resultat === "envoye") bilan.envoyes += 1;
      i += 1;
    }
  } catch (e) {
    if (estTableAbsente(e)) return { envoyes: 0, ecartees: {} };
    throw e;
  }
  return bilan;
}
