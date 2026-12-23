/**
 * [E9b] Lecture de la fenêtre d'une demande venue d'une page de collaborateur (avenant « Demandes
 * reçues par votre page »). Sans `server-only` : lu aussi par le worker.
 *
 * Une fenêtre n'existe que si la demande a été transmise avec coordonnées, qu'un avenant accepté y
 * est rattaché, que l'ouverture réelle a été constatée (`fenetreFinAt`) et que Will ne l'a pas
 * retirée. Table absente (fenêtre app/worker) : aucune fenêtre. Jamais d'écriture ici.
 */
import { prisma } from "@/lib/prisma";
import type { FenetrePage } from "./regle-attribution";

/** Un client (global ou transaction) qui porte la table des demandes. */
export type DbFenetre = {
  teamMemberDemande?: Pick<typeof prisma.teamMemberDemande, "findFirst" | "findMany">;
};

const SELECTION = {
  transmiseAt: true,
  avenantPageId: true,
  fenetreFinAt: true,
  fenetreRetireeAt: true,
  calendlyEventId: true,
} as const;

interface LigneFenetre {
  transmiseAt: Date | null;
  avenantPageId: string | null;
  fenetreFinAt: Date | null;
  fenetreRetireeAt: Date | null;
  calendlyEventId?: string | null;
}

const AUCUNE: Pick<typeof prisma.teamMemberDemande, "findFirst" | "findMany"> = {
  findFirst: (() => Promise.resolve(null)) as never,
  findMany: (() => Promise.resolve([])) as never,
};

/** Client sans la table (copie réduite d'un appelant, fenêtre app/worker) : aucune fenêtre. */
function delegue(db: DbFenetre) {
  return db.teamMemberDemande ?? AUCUNE;
}

function tableAbsente(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

/** Ouverte seulement avec un avenant, une transmission, une fin posée et sans retrait. */
export function fenetreDeLaLigne(l: LigneFenetre | null | undefined): FenetrePage | null {
  if (!l) return null;
  if (l.avenantPageId === null || l.fenetreFinAt === null) return null;
  if (l.fenetreRetireeAt !== null || l.transmiseAt === null) return null;
  return { ouverteAt: l.transmiseAt, finAt: l.fenetreFinAt };
}

/** La fenêtre de la demande liée à cette présentation (`null` : aucune). */
export async function lireFenetrePage(
  presentationId: string,
  db: DbFenetre = prisma,
): Promise<FenetrePage | null> {
  try {
    const l = await delegue(db).findFirst({
      where: { presentationId },
      select: SELECTION,
    });
    return fenetreDeLaLigne(l);
  } catch (e) {
    if (tableAbsente(e)) return null;
    throw e;
  }
}

/**
 * La fenêtre qui vaut pour CE rendez-vous : seulement une visio réservée par Calendly ET rattachée
 * à la demande (`calendlyEventId`). Tout autre rendez-vous suit le droit commun.
 */
export async function lireFenetrePageDuRendezVous(
  presentationId: string,
  rendezVousCle: string | null | undefined,
  db: DbFenetre = prisma,
): Promise<FenetrePage | null> {
  if (!rendezVousCle || !rendezVousCle.startsWith("calendly:")) return null;
  const evenement = rendezVousCle.slice("calendly:".length);
  if (!evenement) return null;
  try {
    const l = await delegue(db).findFirst({
      where: { presentationId },
      select: SELECTION,
    });
    if (!l || l.calendlyEventId !== evenement) return null;
    return fenetreDeLaLigne(l);
  } catch (e) {
    if (tableAbsente(e)) return null;
    throw e;
  }
}

/**
 * La fenêtre d'une demande désignée par son identifiant, quand la présentation n'existe pas encore.
 * `null` si la demande n'appartient pas à cet apporteur.
 */
export async function lireFenetreDemande(
  demandeId: string,
  apporteurId: string,
  db: DbFenetre = prisma,
): Promise<FenetrePage | null> {
  try {
    const l = await delegue(db).findFirst({
      where: { id: demandeId, apporteurId },
      select: SELECTION,
    });
    return fenetreDeLaLigne(l);
  } catch (e) {
    if (tableAbsente(e)) return null;
    throw e;
  }
}

/** UUID au sens large (8-4-4-4-12 hexadécimal) : tout le reste est ignoré sans lecture. */
export function uuidOuNull(v: unknown): string | null {
  return typeof v === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
    ? v.toLowerCase()
    : null;
}

/**
 * [E9c] La demande désignée par `demandeId` à la déclaration : elle doit appartenir à CET
 * apporteur, porter le SIRET saisi et n'être liée à aucune présentation. Sinon `null` : la
 * déclaration est ordinaire. Table absente : `null`.
 */
export async function lireDemandeDeclarable(
  demandeId: string,
  apporteurId: string,
  siret: string,
  db: DbFenetre = prisma,
): Promise<{ id: string; memberId: string; fenetre: FenetrePage | null } | null> {
  try {
    const l = await delegue(db).findFirst({
      where: { id: demandeId, apporteurId },
      select: { id: true, memberId: true, siret: true, presentationId: true, ...SELECTION },
    });
    if (!l || l.siret !== siret || l.presentationId !== null) return null;
    return { id: l.id, memberId: l.memberId, fenetre: fenetreDeLaLigne(l) };
  } catch (e) {
    if (tableAbsente(e)) return null;
    throw e;
  }
}

/**
 * La fenêtre ouverte de CET apporteur pour ce SIRET, quand la déclaration ne donne pas `demandeId`.
 * Plusieurs demandes : la plus ancienne encore ouverte (la plus favorable) ; la seconde ne prolonge rien.
 */
export async function lireFenetreDemandeDuSiret(
  apporteurId: string,
  siret: string,
  maintenant: Date,
  db: DbFenetre = prisma,
): Promise<{ demandeId: string; fenetre: FenetrePage } | null> {
  try {
    const lignes = await delegue(db).findMany({
      where: {
        apporteurId,
        siret,
        informe: "avec_coordonnees",
        avenantPageId: { not: null },
        fenetreFinAt: { not: null, gte: maintenant },
        fenetreRetireeAt: null,
        transmiseAt: { not: null },
      },
      select: { id: true, ...SELECTION },
      orderBy: [{ transmiseAt: "asc" }, { id: "asc" }],
      take: 5,
    });
    for (const l of lignes) {
      const fenetre = fenetreDeLaLigne(l);
      if (fenetre && fenetre.ouverteAt.getTime() <= maintenant.getTime())
        return { demandeId: l.id, fenetre };
    }
    return null;
  } catch (e) {
    if (tableAbsente(e)) return null;
    throw e;
  }
}

/**
 * Pour une liste de présentations : celles dont la demande a une fenêtre ouverte ET dont la visio
 * rattachée est le rendez-vous `cle` (« calendly:<id> »). Rapprochement des rendez-vous.
 */
export async function lireFenetresDesVisios(
  presentationIds: readonly string[],
  rendezVousCle: string,
  db: DbFenetre = prisma,
): Promise<Map<string, FenetrePage>> {
  const sortie = new Map<string, FenetrePage>();
  if (!rendezVousCle.startsWith("calendly:") || presentationIds.length === 0) return sortie;
  const evenement = rendezVousCle.slice("calendly:".length);
  if (!evenement) return sortie;
  try {
    const lignes = await delegue(db).findMany({
      where: { presentationId: { in: [...presentationIds] }, calendlyEventId: evenement },
      select: { presentationId: true, ...SELECTION },
    });
    for (const l of lignes) {
      const f = fenetreDeLaLigne(l);
      if (f && l.presentationId) sortie.set(l.presentationId, f);
    }
    return sortie;
  } catch (e) {
    if (tableAbsente(e)) return sortie;
    throw e;
  }
}
