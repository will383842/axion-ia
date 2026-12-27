/**
 * Origine des ventes contre un vrai Postgres : la reprise n'écrit jamais « Axion » d'office sur une
 * formation déclarée par l'apporteur ; l'audit déclaré, lui, garde la valeur par défaut.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/partners-sync/reprise-origine-formation-postgres.spec.ts
 *
 * Sème puis retire ses propres lignes ; l'historique d'origine reste : la base doit être jetable.
 * Sans `DATABASE_URL` jetable, il est sauté.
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

describe.skipIf(!jetable)("reprise de l'origine sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let reprendre: typeof import("@/features/apporteurs-reseau/origine-vente-reprise").reprendreOrigines;

  const apporteurId = randomUUID();
  const presentationId = randomUUID();
  const clientId = randomUUID();
  const ventes = ["formation", "audit"].map((activite) => ({
    activite,
    devisId: randomUUID(),
    factureId: randomUUID(),
  }));
  const [formation, audit] = ventes as [(typeof ventes)[0], (typeof ventes)[0]];

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ reprendreOrigines: reprendre } =
      await import("@/features/apporteurs-reseau/origine-vente-reprise"));
    await prisma.apporteurReseau.create({
      data: {
        id: apporteurId,
        prenom: "Alex",
        nom: "Essai",
        email: `${apporteurId}@exemple.invalid`,
        emailHash: apporteurId,
        statut: "signe",
        adresse: "1 rue de l'Essai, 38000 Grenoble",
      },
    });
    await prisma.presentationEntreprise.create({
      data: {
        id: presentationId,
        apporteurId,
        siren: "000000000",
        denomination: "Entreprise Fictive",
        personneNom: "essai",
        personneEmail: "essai",
        recueAt: new Date("2026-05-01T10:00:00Z"),
      },
    });
    await prisma.client.create({
      data: { id: clientId, numero: `CLI-${clientId.slice(0, 8)}`, raisonSociale: "Essai" },
    });
    for (const v of ventes) {
      await prisma.devis.create({
        data: {
          id: v.devisId,
          numero: `DEV-${v.devisId.slice(0, 8)}`,
          clientId,
          journeeIa: false,
          montantTotalHtCents: 100_000,
          lignes: [{ designation: v.activite, quantite: 1, prixUnitaireHtCents: 100_000 }],
          mentionTva: "essai",
          dateValidite: new Date("2026-12-31T00:00:00Z"),
        },
      });
      await prisma.factureFormation.create({
        data: {
          id: v.factureId,
          numero: `FAC-${v.factureId.slice(0, 8)}`,
          clientId,
          destinataire: "entreprise",
          destinataireNom: "Essai",
          montantHtCents: 100_000,
          statut: "payee",
          devisId: v.devisId,
          emiseAt: new Date("2026-06-01T10:00:00Z"),
        },
      });
      await prisma.commissionApporteur.create({
        data: {
          apporteurId,
          presentationId,
          factureId: v.factureId,
          activite: v.activite,
          factureHtCents: 100_000,
          statut: "due",
        },
      });
    }
  });

  // Le contrôle volumétrique suivant exige une base sans client étranger : on retire nos lignes.
  // Le journal d'origine, en ajout seul, reste : il ne pointe vers aucune table.
  afterAll(async () => {
    if (!prisma) return;
    const factures = ventes.map((v) => v.factureId);
    await prisma.commissionApporteur.deleteMany({ where: { apporteurId } });
    await prisma.venteOrigine.deleteMany({ where: { factureId: { in: factures } } });
    await prisma.factureFormation.deleteMany({ where: { id: { in: factures } } });
    await prisma.devis.deleteMany({ where: { id: { in: ventes.map((v) => v.devisId) } } });
    await prisma.client.deleteMany({ where: { id: clientId } });
    await prisma.presentationEntreprise.deleteMany({ where: { id: presentationId } });
    await prisma.crmReseauSynchro.deleteMany({ where: { apporteurId } });
    await prisma.apporteurReseau.deleteMany({ where: { id: apporteurId } });
    await prisma.$disconnect();
  });

  it("la formation déclarée reste sans origine et « à vérifier », à chaque passage", async () => {
    for (let passage = 0; passage < 2; passage++) {
      const bilan = await reprendre("passage-quotidien", new Date());
      expect(bilan.aVerifier).toContain(formation.factureId);
      expect(bilan.aVerifier).not.toContain(audit.factureId);
    }
    const lignes = await prisma.venteOrigine.findMany({
      where: { factureId: { in: [formation.factureId, audit.factureId] } },
    });
    expect(lignes.map((l) => [l.factureId, l.origine])).toEqual([
      [audit.factureId, "trouvee_par_axion"],
    ]);
  });
});
