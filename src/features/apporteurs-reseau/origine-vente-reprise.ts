/**
 * Challenges d'apporteurs — reprise de l'origine des ventes existantes (lot 5-C1). Relançable : une
 * facture qui a déjà sa ligne n'est pas touchée. Aucune commission n'est modifiée.
 *
 * Journée dont l'entreprise a été déclarée par l'apporteur : « trouvée par l'apporteur » ; tout le
 * reste : « trouvée par Axion ». Une Journée sans entreprise déclarée est listée « à vérifier » ; si
 * sa période est déjà constatée, rien n'est écrit (le résultat constaté ne bouge pas).
 */
import { prisma } from "@/lib/prisma";

import { jourParisDe } from "./challenge-regles";
import { historique, periodeConstatee, type OrigineVente } from "./origine-vente";
import { ACTIVITE_PRIME_CHALLENGE } from "./prime-challenge";

export interface BilanReprise {
  posees: number;
  dejaPosees: number;
  /** Factures de Journées sans entreprise déclarée : à vérifier par une personne. */
  aVerifier: string[];
}

export async function reprendreOrigines(adminId: string, maintenant: Date): Promise<BilanReprise> {
  const commissions = await prisma.commissionApporteur.findMany({
    where: {
      parrainage: false,
      activite: { not: ACTIVITE_PRIME_CHALLENGE },
      statut: { notIn: ["annulee"] },
    },
    select: { apporteurId: true, factureId: true, presentationId: true },
  });
  const ids = [...new Set(commissions.map((c) => c.factureId))];
  const bilan: BilanReprise = { posees: 0, dejaPosees: 0, aVerifier: [] };
  if (ids.length === 0) return bilan;
  // Un complément ou une reprise n'a aucune facture derrière : il n'est pas repris.
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: ids } },
    select: { id: true, devisId: true, emiseAt: true },
  });
  const devisIds = [...new Set(factures.map((f) => f.devisId).filter((d): d is string => !!d))];
  const devis = devisIds.length
    ? await prisma.devis.findMany({
        where: { id: { in: devisIds } },
        select: { id: true, journeeIa: true },
      })
    : [];
  const journees = new Set(devis.filter((d) => d.journeeIa).map((d) => d.id));
  const deja = new Set(
    (
      await prisma.venteOrigine.findMany({
        where: { factureId: { in: ids } },
        select: { factureId: true },
      })
    ).map((l) => l.factureId),
  );
  for (const f of factures) {
    if (deja.has(f.id)) {
      bilan.dejaPosees += 1;
      continue;
    }
    const siennes = commissions.filter((c) => c.factureId === f.id);
    const journee = !!f.devisId && journees.has(f.devisId);
    const declaree = siennes.some((c) => c.presentationId !== null);
    const origine: OrigineVente =
      journee && declaree ? "trouvee_par_apporteur" : "trouvee_par_axion";
    if (journee && !declaree) {
      bilan.aVerifier.push(f.id);
      const jours = f.emiseAt ? [jourParisDe(f.emiseAt)] : [];
      if (
        await periodeConstatee(
          jours,
          siennes.map((c) => c.apporteurId),
          maintenant,
        )
      )
        continue;
    }
    try {
      await prisma.$transaction(async (tx) => {
        await tx.venteOrigine.create({
          data: { factureId: f.id, origine, poseePar: adminId, poseeLe: maintenant },
        });
        await tx.challengeHistorique.create({
          data: historique(f.id, null, origine, adminId, "reprise"),
        });
      });
      bilan.posees += 1;
    } catch (err) {
      if ((err as { code?: unknown } | null)?.code !== "P2002") throw err;
      bilan.dejaPosees += 1;
    }
  }
  return bilan;
}
