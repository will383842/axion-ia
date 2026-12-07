/**
 * [B3a2] Inviter une personne à créer sa page (e-mail #1, rappels #2) ou lui demander le nouvel accord (#5).
 *
 * Volontairement SANS `server-only` ni `next/*` : le worker réutilisera ces règles (B3b). Aucun envoi groupé ; l'opposition
 * aux sollicitations n'est pas lue ici : `envoyer` → `enqueueEmail` → verdict d'envoi s'en charge.
 */
import { decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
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
  });
  return { resultat, jobId };
}
