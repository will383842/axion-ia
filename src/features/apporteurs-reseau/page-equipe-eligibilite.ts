/**
 * Règles d'éligibilité à l'invitation de page (extraites de `page-equipe-invitation.ts`).
 * Module SANS envoi : le worker d'e-mails les relit au départ du message (rang 0, 15 min après
 * la contresignature) sans tirer l'émetteur : lectures directes (retrait, préavis), jamais `retrait.ts` ni
 * `resiliation.ts` (ils tirent la file d'envoi, interdite sur le trajet du worker — graphe-worker.spec).
 */
import { prisma } from "@/lib/prisma";
import { estTableAbsente } from "@/lib/commercial-application/reponse-entrante";

import { aAccordPageV2 } from "./page-equipe-regles";
import { refusActif } from "./page-equipe-refus";

import type { MotifSansInvitation } from "./page-equipe-invitation-motifs";

export type Eligibilite = { ok: true } | { ok: false; motif: MotifSansInvitation };

const tableAbsente = (e: unknown): boolean =>
  !!e && typeof e === "object" && (e as { code?: unknown }).code === "P2021";

/**
 * ⚠️ TENIR SYNCHRONE avec `retraitDe` (retrait.ts) : copie volontaire, ces modules tirent la file d'envoi,
 * interdite sur le trajet du worker. Toute évolution de la règle doit être reportée ici (et inversement).
 * Même lecture que `retraitDe` : un retrait non remis. Table absente : aucun retrait. */
export async function aUnRetrait(apporteurId: string): Promise<boolean> {
  try {
    const l = await prisma.apporteurReseauRetrait.findUnique({
      where: { apporteurId },
      select: { remisLe: true },
    });
    return l !== null && !l.remisLe;
  } catch (e) {
    if (tableAbsente(e)) return false;
    throw e;
  }
}

/**
 * ⚠️ TENIR SYNCHRONE avec `lireResiliationEnCours` (resiliation.ts) : même raison que `aUnRetrait`.
 * Même lecture que `lireResiliationEnCours` : un préavis notifié, pas encore exécuté. */
export async function aUnPreavis(apporteurId: string): Promise<boolean> {
  try {
    const r = await prisma.apporteurResiliation.findUnique({
      where: { apporteurId },
      select: { executeeAt: true },
    });
    return r !== null && !r.executeeAt;
  } catch (e) {
    if (tableAbsente(e)) return false;
    throw e;
  }
}

/** Contrôles communs aux deux variantes, dans l'ordre : dossier signé, retrait, préavis (W8), refus (B2e). */
async function exclusionsCommunes(apporteurId: string): Promise<MotifSansInvitation | null> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { statut: true, resilieAt: true, effaceLe: true },
  });
  if (!a || a.statut !== "signe" || a.resilieAt || a.effaceLe) return "non_signe";
  if (await aUnRetrait(apporteurId)) return "retire";
  if (await aUnPreavis(apporteurId)) return "preavis";
  if ((await refusActif(apporteurId)) !== null) return "refus";
  return null;
}

/** Mêmes exclusions que l'invitation (dossier signé, retrait, préavis, refus), pour la page provisoire. */
export const exclusionsCommunesPage = exclusionsCommunes;

async function ficheLiee(apporteurId: string): Promise<{
  status: string;
  publicationConsentVersion: string | null;
  withdrawnBy: string | null;
} | null> {
  return prisma.teamMember.findUnique({
    where: { apporteurReseauId: apporteurId },
    select: { status: true, publicationConsentVersion: true, withdrawnBy: true },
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
  // Page retirée depuis la console (démission, blocage) : aucune invitation à refaire sa page.
  if (
    fiche?.status === "retire" &&
    (fiche.withdrawnBy === "demission" || fiche.withdrawnBy === "blocage")
  )
    return { ok: false, motif: "retire" };
  // Une page provisoire (créée à la contresignature) n'est PAS une demande de page : l'invitation à « Ma page » part.
  if (fiche && fiche.status !== "retire" && fiche.status !== "provisoire")
    return { ok: false, motif: "page_demandee" };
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
  // Une page provisoire n'a aucun accord à renouveler : le nouvel accord (#5) ne la concerne pas.
  if (
    !fiche ||
    fiche.status === "publie" ||
    fiche.status === "retire" ||
    fiche.status === "provisoire"
  ) {
    return { ok: false, motif: "non_signe" };
  }
  if (aAccordPageV2(fiche)) return { ok: false, motif: "page_demandee" };
  return { ok: true };
}
