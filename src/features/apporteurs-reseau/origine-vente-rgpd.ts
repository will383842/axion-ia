/**
 * Challenges d'apporteurs — export (art. 15) et effacement de l'origine des ventes (lot 5-C1).
 * Appelé par `src/lib/rgpd-*`. Une table pas encore migrée (fenêtre app/worker) : rien.
 */
import { prisma } from "@/lib/prisma";

const tableAbsente = (e: unknown) => (e as { code?: unknown } | null)?.code === "P2021";

type Lien = { id: string; devisId: string | null };
const cleDe = (f: Lien) => f.devisId ?? f.id;

/** Les factures des commandes qui portent une de SES commissions (hors parrainage). */
async function ventesDe(apporteurId: string): Promise<{ siennes: Set<string>; factures: Lien[] }> {
  const commissions = await prisma.commissionApporteur.findMany({
    where: { apporteurId, parrainage: false },
    select: { factureId: true },
  });
  const siennes = new Set(commissions.map((c) => c.factureId));
  if (siennes.size === 0) return { siennes, factures: [] };
  const lues = await prisma.factureFormation.findMany({
    where: { id: { in: [...siennes] } },
    select: { id: true, devisId: true },
  });
  const devisIds = [...new Set(lues.map((f) => f.devisId).filter((d): d is string => !!d))];
  const soeurs = devisIds.length
    ? await prisma.factureFormation.findMany({
        where: { devisId: { in: devisIds } },
        select: { id: true, devisId: true },
      })
    : [];
  return {
    siennes,
    factures: [...new Map([...lues, ...soeurs].map((f) => [f.id, f])).values()],
  };
}

/** L'origine de SES ventes et les écritures qui l'ont changée (jamais l'administrateur auteur). */
export async function lireOriginesVentes(apporteurId: string) {
  try {
    const { siennes, factures } = await ventesDe(apporteurId);
    if (siennes.size === 0) return [];
    const lignes = await prisma.venteOrigine.findMany({
      where: { factureId: { in: [...siennes] } },
      orderBy: { poseeLe: "asc" },
      select: { factureId: true, origine: true, preuve: true, motif: true, poseeLe: true },
    });
    if (lignes.length === 0) return [];
    // Commande partagée : le texte libre peut parler de l'AUTRE apporteur. Il n'est rendu à aucun des deux.
    const autres = await prisma.commissionApporteur.findMany({
      where: {
        factureId: { in: factures.map((f) => f.id) },
        parrainage: false,
        apporteurId: { not: apporteurId },
      },
      select: { factureId: true },
    });
    const cles = new Map(factures.map((f) => [f.id, cleDe(f)]));
    const partagees = new Set(autres.map((c) => cles.get(c.factureId)));
    const ecritures = await prisma.challengeHistorique.findMany({
      where: { objetType: "vente_origine", objetId: { in: lignes.map((l) => l.factureId) } },
      orderBy: { creeAt: "asc" },
      select: { objetId: true, avant: true, apres: true, motif: true, creeAt: true },
    });
    return lignes.map((l) => {
      const partagee = partagees.has(cles.get(l.factureId));
      return {
        origine: l.origine,
        preuve: partagee ? null : l.preuve,
        motif: partagee ? null : l.motif,
        poseeLe: l.poseeLe,
        historique: ecritures
          .filter((h) => h.objetId === l.factureId)
          .map((h) => ({ avant: h.avant, apres: h.apres, evenement: h.motif, le: h.creeAt })),
      };
    });
  } catch (e) {
    if (tableAbsente(e)) return [];
    throw e;
  }
}

async function vider(factureIds: string[]): Promise<void> {
  if (factureIds.length === 0) return;
  await prisma.venteOrigine.updateMany({
    where: { factureId: { in: factureIds } },
    data: { preuve: null, motif: null },
  });
}

/** Effacement d'un apporteur : la ligne reste avec la facture ; preuve et motif (texte libre) sont vidés. */
export async function viderOriginesVentes(apporteurId: string): Promise<void> {
  try {
    await vider((await ventesDe(apporteurId)).factures.map((f) => f.id));
  } catch (e) {
    if (!tableAbsente(e)) throw e;
  }
}

/**
 * Effacement d'un client : mêmes textes, qui peuvent le nommer. Y compris quand la fiche est gardée pour ses
 * factures : ces deux textes ne sont pas des pièces comptables.
 */
export async function viderOriginesVentesClients(clientIds: readonly string[]): Promise<void> {
  if (clientIds.length === 0) return;
  try {
    const duClient = { clientId: { in: [...clientIds] } };
    const factures = await prisma.factureFormation.findMany({
      where: { OR: [duClient, { devis: duClient }] },
      select: { id: true },
    });
    await vider(factures.map((f) => f.id));
  } catch (e) {
    if (!tableAbsente(e)) throw e;
  }
}
