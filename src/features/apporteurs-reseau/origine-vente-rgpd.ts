/**
 * Challenges d'apporteurs — export (art. 15) et effacement de l'origine des ventes (lot 5-C1).
 * Appelé par `src/lib/rgpd-*`. Une table pas encore migrée (fenêtre app/worker) : rien.
 */
import { prisma } from "@/lib/prisma";

const tableAbsente = (e: unknown) => (e as { code?: unknown } | null)?.code === "P2021";

async function facturesDe(apporteurId: string): Promise<string[]> {
  const siennes = await prisma.commissionApporteur.findMany({
    where: { apporteurId, parrainage: false },
    select: { factureId: true },
  });
  return [...new Set(siennes.map((c) => c.factureId))];
}

/** L'origine de SES ventes et les écritures qui l'ont changée (jamais l'administrateur auteur). */
export async function lireOriginesVentes(apporteurId: string) {
  try {
    const factureIds = await facturesDe(apporteurId);
    if (factureIds.length === 0) return [];
    const lignes = await prisma.venteOrigine.findMany({
      where: { factureId: { in: factureIds } },
      orderBy: { poseeLe: "asc" },
      select: { factureId: true, origine: true, preuve: true, motif: true, poseeLe: true },
    });
    if (lignes.length === 0) return [];
    const ecritures = await prisma.challengeHistorique.findMany({
      where: { objetType: "vente_origine", objetId: { in: lignes.map((l) => l.factureId) } },
      orderBy: { creeAt: "asc" },
      select: { objetId: true, avant: true, apres: true, motif: true, creeAt: true },
    });
    return lignes.map((l) => ({
      origine: l.origine,
      preuve: l.preuve,
      motif: l.motif,
      poseeLe: l.poseeLe,
      historique: ecritures
        .filter((h) => h.objetId === l.factureId)
        .map((h) => ({ avant: h.avant, apres: h.apres, evenement: h.motif, le: h.creeAt })),
    }));
  } catch (e) {
    if (tableAbsente(e)) return [];
    throw e;
  }
}

/** La ligne reste avec la facture ; la preuve et le motif (texte libre) sont vidés. */
export async function viderOriginesVentes(apporteurId: string): Promise<void> {
  try {
    const factureIds = await facturesDe(apporteurId);
    if (factureIds.length === 0) return;
    await prisma.venteOrigine.updateMany({
      where: { factureId: { in: factureIds } },
      data: { preuve: null, motif: null },
    });
  } catch (e) {
    if (!tableAbsente(e)) throw e;
  }
}
