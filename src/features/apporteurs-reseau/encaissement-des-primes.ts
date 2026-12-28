// Challenges d'apporteurs — une prime attend aussi quand l'encaissement d'une vente qui la fonde manque.
//
// Même règle que pour la commission de la même vente (`facturesNonEncaissees`, facturation.ts) : par
// commande, une facture marquée payée sans les encaissements, ou rouverte après un rejet, n'est pas
// encaissée ; une commande sans un euro reçu non plus. Recopiée ici : la facturation ne l'exporte pas.

import { prisma } from "@/lib/prisma";
import { ttcCents } from "@/server/qualiopi/financements/facture-vivante";

/** Les rangs des preuves dont la commande n'est pas encaissée. */
export async function preuvesNonEncaissees(
  preuves: ReadonlyArray<{ factureId?: string; factureCleId?: string }>,
): Promise<Set<number>> {
  const ids = [
    ...new Set(
      preuves.flatMap((p) => [p.factureId, p.factureCleId]).filter((x): x is string => !!x),
    ),
  ];
  if (ids.length === 0) return new Set();
  const cles = await prisma.factureFormation.findMany({
    where: { id: { in: ids } },
    select: { id: true, devisId: true },
  });
  const devis = [...new Set(cles.map((f) => f.devisId).filter((d): d is string => !!d))];
  const seules = cles.filter((f) => !f.devisId).map((f) => f.id);
  const factures = await prisma.factureFormation.findMany({
    where: {
      OR: [{ id: { in: seules } }, { devisId: { in: devis }, avoirDeId: null }],
      statut: { notIn: ["brouillon", "annulee"] },
    },
    select: {
      id: true,
      devisId: true,
      statut: true,
      montantHtCents: true,
      montantTtcCents: true,
      montantTvaCents: true,
      avoirs: {
        where: { statut: { not: "annulee" } },
        select: { montantHtCents: true, montantTtcCents: true, montantTvaCents: true },
      },
      payments: { select: { amountCents: true, status: true } },
    },
  });
  const fautives = new Set<string>();
  const parCommande = new Map<string, number>();
  for (const f of factures) {
    const encaisseCents = f.payments
      .filter((p) => p.status === "succeeded")
      .reduce((s, p) => s + p.amountCents, 0);
    const duNetCents = f.avoirs.reduce((s, a) => s + ttcCents(a), ttcCents(f));
    const htNetCents = f.avoirs.reduce((s, a) => s + a.montantHtCents, f.montantHtCents);
    const couverte = htNetCents <= 0 || encaisseCents >= duNetCents;
    const cle = f.devisId ?? f.id;
    parCommande.set(cle, (parCommande.get(cle) ?? 0) + encaisseCents);
    if (!couverte && (f.statut === "payee" || f.payments.some((p) => p.status === "failed")))
      fautives.add(cle);
  }
  for (const [cle, encaisseCents] of parCommande) if (encaisseCents <= 0) fautives.add(cle);
  const commandeDe = new Map(cles.map((f) => [f.id, f.devisId ?? f.id]));
  return new Set(
    preuves.flatMap((p, i) =>
      [p.factureId, p.factureCleId].some((id) => id && fautives.has(commandeDe.get(id) ?? id))
        ? [i]
        : [],
    ),
  );
}
