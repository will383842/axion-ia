// Challenges d'apporteurs — une prime attend aussi quand l'encaissement d'une vente qui la fonde manque.
//
// Même règle que pour la commission de la même vente (`facturesNonEncaissees`, facturation.ts) : par
// commande, une facture marquée payée sans les encaissements, ou rouverte après un rejet, n'est pas
// encaissée ; une commande sans un euro reçu non plus. Recopiée ici : la facturation ne l'exporte pas.

import { prisma } from "@/lib/prisma";
import { ttcCents } from "@/server/qualiopi/financements/facture-vivante";

export async function ventesNonEncaissees(
  preuves: ReadonlyArray<{ factureId?: string; factureCleId?: string }>,
): Promise<string[]> {
  const ids = [
    ...new Set(
      preuves.flatMap((p) => [p.factureId, p.factureCleId]).filter((x): x is string => !!x),
    ),
  ];
  if (ids.length === 0) return [];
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
      numero: true,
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
  const numeros: string[] = [];
  const parCommande = new Map<string, { encaisseCents: number; numeros: string[] }>();
  for (const f of factures) {
    const encaisseCents = f.payments
      .filter((p) => p.status === "succeeded")
      .reduce((s, p) => s + p.amountCents, 0);
    const duNetCents = f.avoirs.reduce((s, a) => s + ttcCents(a), ttcCents(f));
    const htNetCents = f.avoirs.reduce((s, a) => s + a.montantHtCents, f.montantHtCents);
    const couverte = htNetCents <= 0 || encaisseCents >= duNetCents;
    const cle = f.devisId ?? f.id;
    const cur = parCommande.get(cle) ?? { encaisseCents: 0, numeros: [] };
    cur.encaisseCents += encaisseCents;
    cur.numeros.push(f.numero);
    parCommande.set(cle, cur);
    if (!couverte && (f.statut === "payee" || f.payments.some((p) => p.status === "failed")))
      numeros.push(f.numero);
  }
  for (const c of parCommande.values()) if (c.encaisseCents <= 0) numeros.push(...c.numeros);
  return [...new Set(numeros)].sort();
}
