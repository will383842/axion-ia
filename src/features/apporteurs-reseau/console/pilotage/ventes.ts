/**
 * Les VENTES de chaque apporteur (lecture seule) : les factures payées des commandes qui lui ont ouvert une
 * commission, avoirs déduits. Le net est celui de `netDeLaCommande` (source unique du prix net), jamais un
 * calcul propre à cet écran.
 */
import { prisma } from "@/lib/prisma";

import { netDeLaCommande, type FactureDeCommande } from "../../commandes";
import { estPrimeChallenge } from "../../prime-challenge";

export interface Vente {
  apporteurId: string;
  payeeAt: Date;
  /** Hors taxes, avoirs déduits. Peut valoir 0 (facture entièrement remboursée). */
  htCents: number;
}

const SELECTION = {
  id: true,
  devisId: true,
  statut: true,
  avoirDeId: true,
  montantHtCents: true,
  emiseAt: true,
  paidAt: true,
} as const;

type Facture = FactureDeCommande & { paidAt: Date | null };

/** `apporteurIds` absent : tous les apporteurs. La part de parrainage et les primes ne sont pas des ventes. */
export async function lireVentes(apporteurIds?: readonly string[]): Promise<Vente[]> {
  if (apporteurIds && apporteurIds.length === 0) return [];
  const lignes = (
    await prisma.commissionApporteur.findMany({
      where: {
        parrainage: false,
        statut: { notIn: ["annulee", "retenue"] },
        ...(apporteurIds ? { apporteurId: { in: [...apporteurIds] } } : {}),
      },
      select: { apporteurId: true, factureId: true, activite: true },
    })
  ).filter((l) => !estPrimeChallenge(l));
  if (lignes.length === 0) return [];

  // La commission porte UNE facture de la commande : les autres (acompte, solde) se retrouvent par le devis.
  // Une reprise ou un complément porte un identifiant sans facture : il ne ramène rien.
  const cles = (await prisma.factureFormation.findMany({
    where: { id: { in: lignes.map((l) => l.factureId) } },
    select: SELECTION,
  })) as Facture[];
  const devisIds = [...new Set(cles.map((f) => f.devisId).filter((d): d is string => d !== null))];
  const soeurs = devisIds.length
    ? ((await prisma.factureFormation.findMany({
        where: { devisId: { in: devisIds }, avoirDeId: null },
        select: SELECTION,
      })) as Facture[])
    : [];
  const factures = new Map([...cles, ...soeurs].map((f) => [f.id, f]));
  const avoirs = (await prisma.factureFormation.findMany({
    where: { avoirDeId: { in: [...factures.keys()] } },
    select: SELECTION,
  })) as Facture[];

  const parCle = new Map(cles.map((f) => [f.id, f]));
  const vues = new Set<string>();
  const ventes: Vente[] = [];
  for (const l of lignes) {
    const cle = parCle.get(l.factureId);
    if (!cle) continue;
    const commande = cle.devisId
      ? [...factures.values()].filter((f) => f.devisId === cle.devisId && f.avoirDeId === null)
      : [cle];
    for (const f of commande) {
      const marque = `${l.apporteurId}:${f.id}`;
      if (vues.has(marque) || f.statut !== "payee" || !f.paidAt) continue;
      vues.add(marque);
      ventes.push({
        apporteurId: l.apporteurId,
        payeeAt: f.paidAt,
        htCents: netDeLaCommande([f], avoirs).netCents,
      });
    }
  }
  return ventes;
}
