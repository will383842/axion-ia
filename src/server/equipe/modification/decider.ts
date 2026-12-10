/**
 * « Ma page web » (lot 7) : la décision de Will sur une modification demandée pour une page EN LIGNE.
 *
 * « Valider et publier » est le SEUL moment où un nouveau texte remplace celui qui est en ligne : chaque proposition
 * retenue devient une ligne `will` nouvelle « en vigueur » (jamais d'écrasement, `retenirProposition`). « Écarter »
 * ne change rien en ligne. Un double clic ne décide qu'une fois (la ligne `chef` est prise par une écriture
 * conditionnelle sur son motif). Codes seulement dans les événements.
 */
import { prisma } from "@/lib/prisma";
import { changerStatutTexte } from "@/server/equipe/textes/ecrire";
import { retenirProposition } from "@/server/equipe/textes/retenir";

import { MOTIF_MODIFICATION, ORIGINE_MODIFICATION_PAGE, constatsModification } from "./bornes";

export type IssueDecision =
  | { ok: true; memberId: string; slug: string; apporteurId: string | null; sections: string[] }
  | { ok: false; motif: "introuvable" | "deja_decidee" | "pas_en_ligne" | "rien_a_publier" };

export interface DepsDecision {
  db?: typeof prisma;
  retenir?: typeof retenirProposition;
}

async function charger(chefId: string, db: typeof prisma) {
  const ligne = await db.teamPageAmelioration.findUnique({
    where: { id: chefId },
    select: {
      id: true,
      memberId: true,
      nature: true,
      origineDemande: true,
      etat: true,
      motif: true,
      constats: true,
    },
  });
  if (
    !ligne ||
    ligne.nature !== "chef" ||
    ligne.origineDemande !== ORIGINE_MODIFICATION_PAGE ||
    ligne.etat !== "terminee"
  ) {
    return null;
  }
  return ligne;
}

export async function validerModification(
  chefId: string,
  adminId: string,
  deps: DepsDecision = {},
): Promise<IssueDecision> {
  const db = deps.db ?? prisma;
  const retenir = deps.retenir ?? retenirProposition;
  const ligne = await charger(chefId, db);
  if (!ligne) return { ok: false, motif: "introuvable" };
  if (ligne.motif !== MOTIF_MODIFICATION.prete) return { ok: false, motif: "deja_decidee" };
  const c = constatsModification(ligne.constats);

  const m = await db.teamMember.findUnique({
    where: { id: ligne.memberId },
    select: { slug: true, status: true, apporteurReseauId: true, erasureRequestedAt: true },
  });
  if (!m || m.status !== "publie" || m.erasureRequestedAt)
    return { ok: false, motif: "pas_en_ligne" };

  // Les propositions encore ouvertes, de CETTE fiche et des sections visées ; la plus récente de chaque section gagne.
  const lignes = await db.teamMemberTexte.findMany({
    where: { id: { in: c.propositions }, memberId: ligne.memberId, statut: "proposition" },
    select: { id: true, section: true, creeLe: true },
    orderBy: { creeLe: "desc" },
  });
  const retenues = new Map<string, string>();
  const autres: string[] = [];
  for (const l of lignes) {
    if (!c.sections.includes(l.section)) autres.push(l.id);
    else if (retenues.has(l.section)) autres.push(l.id);
    else retenues.set(l.section, l.id);
  }
  if (retenues.size === 0) return { ok: false, motif: "rien_a_publier" };

  // Un seul clic décide : la ligne n'est prise qu'une fois.
  const prise = await db.teamPageAmelioration.updateMany({
    where: { id: chefId, motif: MOTIF_MODIFICATION.prete },
    data: { motif: MOTIF_MODIFICATION.publiee },
  });
  if (prise.count !== 1) return { ok: false, motif: "deja_decidee" };

  const sections: string[] = [];
  for (const [section, texteId] of retenues) {
    const r = await retenir(texteId, adminId);
    if (r) sections.push(section);
  }
  for (const id of autres)
    await changerStatutTexte(id, "proposition", "ecartee", db).catch(() => undefined);
  if (c.demandeId) {
    await changerStatutTexte(c.demandeId, "proposition", "ecartee", db).catch(() => undefined);
  }
  await db.teamMemberEvent
    .create({
      data: {
        memberId: ligne.memberId,
        action: "modification_publiee",
        actor: adminId.slice(0, 64),
        details: { chef: chefId, sections },
      },
    })
    .catch(() => undefined);
  return {
    ok: true,
    memberId: ligne.memberId,
    slug: m.slug,
    apporteurId: m.apporteurReseauId,
    sections,
  };
}

export async function ecarterModification(
  chefId: string,
  adminId: string,
  deps: DepsDecision = {},
): Promise<{ ok: boolean }> {
  const db = deps.db ?? prisma;
  const ligne = await charger(chefId, db);
  if (!ligne || ligne.motif !== MOTIF_MODIFICATION.prete) return { ok: false };
  const prise = await db.teamPageAmelioration.updateMany({
    where: { id: chefId, motif: MOTIF_MODIFICATION.prete },
    data: { motif: MOTIF_MODIFICATION.ecartee },
  });
  if (prise.count !== 1) return { ok: false };
  const c = constatsModification(ligne.constats);
  for (const id of [...c.propositions, ...(c.demandeId ? [c.demandeId] : [])]) {
    await db.teamMemberTexte
      .updateMany({
        where: { id, memberId: ligne.memberId, statut: "proposition" },
        data: { statut: "ecartee" },
      })
      .catch(() => undefined);
  }
  await db.teamMemberEvent
    .create({
      data: {
        memberId: ligne.memberId,
        action: "modification_ecartee",
        actor: adminId.slice(0, 64),
        details: { chef: chefId },
      },
    })
    .catch(() => undefined);
  return { ok: true };
}
