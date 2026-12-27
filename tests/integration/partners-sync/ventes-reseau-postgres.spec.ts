/**
 * Ventes par apporteur (CRM10, partie 1) contre un vrai Postgres, avec le constat des challenges pour
 * témoin sur les seules Journées IA.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/partners-sync/ventes-reseau-postgres.spec.ts
 *
 * `lireJournees` n'est pas exportée : elle est jouée par `recompterPrime` (mêmes commandes, mêmes
 * jours de paiement), et les montants par `netDeLaCommande`, la fonction dont elle tire son net.
 *
 * Sème ses propres lignes et les supprime. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env["DATABASE_URL"];
const jetable = (() => {
  if (!url) return false;
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      (/test/i.test(base) || base === "axion_ia_ci") &&
      process.env["NODE_ENV"] !== "production"
    );
  } catch {
    return false;
  }
})();

describe.skipIf(!jetable)("ventes réseau sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let calculer: typeof import("@/server/crm-sync/ventes-reseau").calculerVentesReseau;
  let recompter: typeof import("@/features/apporteurs-reseau/challenge-constat").recompterPrime;
  let netDeLaCommande: typeof import("@/features/apporteurs-reseau/commandes").netDeLaCommande;

  const apporteurId = randomUUID();
  const filleulId = randomUUID();
  const clientId = randomUUID();
  const devisIa = randomUUID();
  const devisAutre = randomUUID();
  const acompte = randomUUID();
  const solde = randomUUID();
  const autre = randomUUID();
  const libre = randomUUID();
  const avoirSolde = randomUUID();
  const avoirLibre = randomUUID();
  const essai = randomUUID();
  const suffixe = randomUUID().slice(0, 8);

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ calculerVentesReseau: calculer } = await import("@/server/crm-sync/ventes-reseau"));
    ({ recompterPrime: recompter } =
      await import("@/features/apporteurs-reseau/challenge-constat"));
    ({ netDeLaCommande } = await import("@/features/apporteurs-reseau/commandes"));

    for (const [id, parrainId] of [
      [apporteurId, null],
      [filleulId, apporteurId],
    ] as const) {
      await prisma.apporteurReseau.create({
        data: {
          id,
          parrainId,
          prenom: "Alex",
          nom: "Essai",
          email: `${id}@exemple.invalid`,
          emailHash: id,
          statut: "signe",
          adresse: "1 rue de l'Essai, 38000 Grenoble",
          signeParSocieteAt: new Date("2026-01-02T10:00:00Z"),
        },
      });
    }
    await prisma.client.create({
      data: { id: clientId, numero: `CLI-${suffixe}`, raisonSociale: "Essai" },
    });
    for (const [id, journeeIa, total, designation, quantite] of [
      [devisIa, true, 298_000, "Journée IA", 2],
      [devisAutre, false, 120_000, "Formation", 1],
    ] as const) {
      await prisma.devis.create({
        data: {
          id,
          numero: `DEV-${id.slice(0, 8)}`,
          clientId,
          journeeIa,
          montantTotalHtCents: total,
          lignes: [{ designation, quantite, prixUnitaireHtCents: total / quantite }],
          mentionTva: "essai",
          dateValidite: new Date("2026-12-31T00:00:00Z"),
        },
      });
    }
    const facture = async (
      id: string,
      montantHtCents: number,
      extra: { devisId?: string; paidAt?: string; avoirDeId?: string },
    ) => {
      await prisma.factureFormation.create({
        data: {
          id,
          numero: `FAC-${id.slice(0, 8)}`,
          clientId,
          destinataire: "entreprise",
          destinataireNom: "Essai",
          montantHtCents,
          statut: extra.avoirDeId ? "emise" : "payee",
          devisId: extra.devisId ?? null,
          avoirDeId: extra.avoirDeId ?? null,
          emiseAt: new Date("2026-06-01T10:00:00Z"),
          paidAt: extra.paidAt ? new Date(extra.paidAt) : null,
        },
      });
    };
    await facture(acompte, 89_400, { devisId: devisIa, paidAt: "2026-06-05T10:00:00Z" });
    await facture(solde, 208_600, { devisId: devisIa, paidAt: "2026-07-14T23:30:00Z" });
    await facture(avoirSolde, -74_500, { avoirDeId: solde });
    await facture(autre, 120_000, { devisId: devisAutre, paidAt: "2026-07-15T08:00:00Z" });
    await facture(libre, 50_000, { paidAt: "2026-08-01T08:00:00Z" });
    await facture(avoirLibre, -10_000, { avoirDeId: libre });
    await facture(essai, 70_000, { paidAt: "2026-09-01T08:00:00Z" });
    await prisma.factureFormation.update({
      where: { id: essai },
      data: { numero: `FAC-ESSAI-${suffixe}` },
    });
    for (const factureId of [solde, autre, libre, essai]) {
      await prisma.commissionApporteur.create({
        data: { apporteurId, factureId, activite: "formation", factureHtCents: 1, statut: "due" },
      });
    }
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.commissionApporteur.deleteMany({ where: { apporteurId } });
    await prisma.factureFormation.deleteMany({ where: { id: { in: [avoirSolde, avoirLibre] } } });
    await prisma.factureFormation.deleteMany({
      where: { id: { in: [acompte, solde, autre, libre, essai] } },
    });
    await prisma.devis.deleteMany({ where: { id: { in: [devisIa, devisAutre] } } });
    await prisma.client.deleteMany({ where: { id: clientId } });
    await prisma.apporteurReseau.deleteMany({ where: { id: filleulId } });
    await prisma.apporteurReseau.deleteMany({ where: { id: apporteurId } });
    await prisma.$disconnect();
  });

  it("rend les commandes payées, nettes des avoirs, au jour de Paris", async () => {
    const resultats = await calculer([apporteurId, "pas-un-uuid"]);
    expect(resultats.get("pas-un-uuid")).toEqual({ anomalie: "apporteur_inconnu" });
    expect(resultats.get(apporteurId)).toEqual({
      departement: "38",
      cooptations: 1,
      ventes: [
        { jour: "2026-07-15", nombre: 2, ca_centimes: 223_500 + 120_000 },
        { jour: "2026-08-01", nombre: 1, ca_centimes: 40_000 },
      ],
    });
  });

  it("égale le constat des challenges sur les seules Journées IA (commandes et montants)", async () => {
    const constat = await recompter(
      {
        debutLe: new Date("2026-01-01"),
        finLe: new Date("2026-12-31"),
        paiementJusquAu: null,
        seuil: 1,
        reglement: "",
        suspenduLe: null,
        produit: "journee-ia",
        produitsEligibles: null,
      },
      apporteurId,
    );
    expect(constat.preuves).toHaveLength(1);
    const [preuve] = constat.preuves;
    expect(preuve).toMatchObject({ factureCleId: solde, payeeIntegralementLe: "2026-07-15" });

    // La commande du constat, seule : on écarte les autres commissions.
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId, factureId: { in: [autre, libre, essai] } },
      data: { statut: "annulee" },
    });
    const pieces = await prisma.factureFormation.findMany({
      where: { id: { in: [acompte, solde, avoirSolde] } },
    });
    const { netCents, brutCents } = netDeLaCommande(
      pieces.filter((p) => p.devisId === devisIa),
      pieces,
    );
    expect(netCents).toBeLessThan(brutCents);
    expect((await calculer([apporteurId])).get(apporteurId)).toMatchObject({
      ventes: [{ jour: preuve!.payeeIntegralementLe, nombre: 1, ca_centimes: netCents }],
    });
  });
});
