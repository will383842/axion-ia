/**
 * SOLDE ANNULÉ PAR AVOIR, contre un VRAI Postgres : `lireSignalements` lit les vraies factures, avoirs
 * et encaissements. Montants et SIREN inventés.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/solde-avoir-postgres.spec.ts
 *
 * Sème ses propres lignes et les supprime. Sans `DATABASE_URL` d'une base jetable, il se SAUTE.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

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

describe.skipIf(!jetable)("solde annulé par avoir sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let sig: typeof import("@/features/apporteurs-reseau/signalements-presentation");

  // Plus de 24 mois après les factures : aucun autre signalement (facture ou devis récent).
  const EMISE = new Date("2024-01-10T10:00:00.000Z");
  const MAINTENANT = new Date("2027-01-10T10:00:00.000Z");
  const cree = { clients: [] as string[], factures: [] as string[] };
  let compteur = 0;
  const frais = () => `${Date.now() % 100000}${++compteur}`;

  async function client(): Promise<{ id: string; siren: string }> {
    const siren = `84${frais()}0000`.slice(0, 9);
    const c = await prisma.client.create({
      data: { numero: `T-CLI-${frais()}`, raisonSociale: "test-solde-avoir", siren },
      select: { id: true },
    });
    cree.clients.push(c.id);
    return { id: c.id, siren };
  }

  async function devis(clientId: string): Promise<string> {
    const d = await prisma.devis.create({
      data: {
        numero: `T-DEV-${frais()}`,
        clientId,
        statut: "accepte",
        acceptedAt: EMISE,
        createdAt: EMISE,
        sentAt: EMISE,
        lignes: [],
        montantTotalHtCents: 100_000,
        mentionTva: "test",
        dateValidite: EMISE,
      },
      select: { id: true },
    });
    return d.id;
  }

  async function facture(
    clientId: string,
    devisId: string | null,
    montantHtCents: number,
    statut: "emise" | "payee",
    plus: { avoirDeId?: string; gesteCommercial?: boolean } = {},
  ): Promise<string> {
    const id = randomUUID();
    await prisma.factureFormation.create({
      data: {
        id,
        numero: `T-FAC-${frais()}`,
        clientId,
        devisId,
        destinataire: "entreprise",
        destinataireNom: "test",
        montantHtCents,
        statut,
        emiseAt: EMISE,
        ...plus,
      },
    });
    cree.factures.push(id);
    if (statut === "payee" && !plus.avoirDeId)
      await prisma.payment.create({
        data: {
          factureFormationId: id,
          provider: "manual_wire",
          amountCents: montantHtCents,
          type: "deposit",
          status: "succeeded",
          paidAt: EMISE,
        },
      });
    return id;
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    sig = await import("@/features/apporteurs-reseau/signalements-presentation");
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.payment.deleteMany({ where: { factureFormationId: { in: cree.factures } } });
    // Les avoirs d'abord (clé vers la facture d'origine).
    await prisma.factureFormation.deleteMany({
      where: { id: { in: cree.factures }, avoirDeId: { not: null } },
    });
    await prisma.factureFormation.deleteMany({ where: { id: { in: cree.factures } } });
    await prisma.devis.deleteMany({ where: { clientId: { in: cree.clients } } });
    await prisma.client.deleteMany({ where: { id: { in: cree.clients } } });
    await prisma.$disconnect();
  });

  it("acompte 300,00 payé, solde 700,00 annulé par avoir, puis refait", async () => {
    const c = await client();
    const d = await devis(c.id);
    await facture(c.id, d, 30_000, "payee");
    const solde = await facture(c.id, d, 70_000, "emise");
    expect(await sig.lireSignalements(c.siren, MAINTENANT)).toEqual([]);

    await facture(c.id, null, -70_000, "emise", { avoirDeId: solde });
    expect(await sig.lireSignalements(c.siren, MAINTENANT)).toEqual([
      { type: "devis_signe_non_facture", nombre: 1, soldeAnnule: true },
    ]);

    await facture(c.id, d, 70_000, "emise");
    expect(await sig.lireSignalements(c.siren, MAINTENANT)).toEqual([]);
  });

  it("geste commercial : le devis reste entièrement facturé", async () => {
    const c = await client();
    const d = await devis(c.id);
    await facture(c.id, d, 30_000, "payee");
    const solde = await facture(c.id, d, 70_000, "emise");
    await facture(c.id, null, -70_000, "emise", { avoirDeId: solde, gesteCommercial: true });
    expect(await sig.lireSignalements(c.siren, MAINTENANT)).toEqual([]);
  });
});
