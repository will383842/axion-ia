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
import { aAccordPageV2 } from "./page-equipe-regles";
import { refusActif } from "./page-equipe-refus";
import { lireResiliationEnCours } from "./resiliation";
import { retraitDe } from "./retrait";

import type { MotifSansInvitation } from "./page-equipe-invitation-motifs";

export type { MotifSansInvitation };

export type Eligibilite = { ok: true } | { ok: false; motif: MotifSansInvitation };

/** Contrôles communs aux deux variantes, dans l'ordre : dossier signé, retrait, préavis (W8), refus (B2e). */
async function exclusionsCommunes(apporteurId: string): Promise<MotifSansInvitation | null> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { statut: true, resilieAt: true, effaceLe: true },
  });
  if (!a || a.statut !== "signe" || a.resilieAt || a.effaceLe) return "non_signe";
  if ((await retraitDe(apporteurId)) !== null) return "retire";
  if ((await lireResiliationEnCours(apporteurId)) !== null) return "preavis";
  if ((await refusActif(apporteurId)) !== null) return "refus";
  return null;
}

async function ficheLiee(
  apporteurId: string,
): Promise<{ status: string; publicationConsentVersion: string | null } | null> {
  return prisma.teamMember.findUnique({
    where: { apporteurReseauId: apporteurId },
    select: { status: true, publicationConsentVersion: true },
  });
}

async function aUnBrouillon(apporteurId: string): Promise<boolean> {
  try {
    const l = await prisma.teamPageBrouillon.findUnique({
      where: { apporteurId },
      select: { id: true },
    });
    return l !== null;
  } catch (e) {
    if (estTableAbsente(e)) return false;
    throw e;
  }
}

/** Invitation (#1) et rappels (#2) : seulement à qui n'a pas encore demandé sa page ni commencé un brouillon. */
export async function eligibiliteInvitationPage(apporteurId: string): Promise<Eligibilite> {
  const motif = await exclusionsCommunes(apporteurId);
  if (motif) return { ok: false, motif };
  const fiche = await ficheLiee(apporteurId);
  if (fiche && fiche.status !== "retire") return { ok: false, motif: "page_demandee" };
  if (await aUnBrouillon(apporteurId)) return { ok: false, motif: "brouillon" };
  return { ok: true };
}

/**
 * Nouvel accord (#5) : une fiche liée, pas encore publiée, dont l'accord n'est pas déjà la v2.
 * Sans fiche exploitable, le motif est « non_signe » (phrase générique) ; accord déjà v2 : « page_demandee ».
 */
export async function eligibiliteAccordV2(apporteurId: string): Promise<Eligibilite> {
  const motif = await exclusionsCommunes(apporteurId);
  if (motif) return { ok: false, motif };
  const fiche = await ficheLiee(apporteurId);
  if (!fiche || fiche.status === "publie" || fiche.status === "retire") {
    return { ok: false, motif: "non_signe" };
  }
  if (aAccordPageV2(fiche)) return { ok: false, motif: "page_demandee" };
  return { ok: true };
}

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
}): string {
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

const DELAI_CONTRESIGNATURE_MS = 48 * 60 * 60 * 1000;
/** Au plus dix invitations par passage ; une toutes les 6 minutes (40 par heure : débit commun du site). */
const MAX_PAR_PASSAGE = 10;
const ECART_ENVOIS_MS = 6 * 60 * 1000;

/** Écrit la ligne de rang 0. Une ligne déjà là pour ce `jobId` (course, rejeu) n'est pas une erreur. */
export async function noterInvitationRang0(l: {
  apporteurId: string;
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
        rang: 0,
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

/**
 * [B3b] Étape du passage quotidien : l'invitation #1 part deux jours après la contresignature, seulement pour un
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
          lte: new Date(maintenant.getTime() - DELAI_CONTRESIGNATURE_MS),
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
