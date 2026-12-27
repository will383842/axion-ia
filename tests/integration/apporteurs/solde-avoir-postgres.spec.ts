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
  const cree = { clients: [] as string[], factures: [] as string[], apporteurs: [] as string[] };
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

  /** Un apporteur et sa présentation en cours sur ce SIREN (et cet établissement). */
  async function presentation(siren: string, siret: string): Promise<string> {
    const id = randomUUID();
    cree.apporteurs.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        statut: "signe",
        prenom: "Dominique",
        nom: "Démo",
        email: `${id}@apporteur.test`,
        emailHash: randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, ""),
      },
    });
    const p = await prisma.presentationEntreprise.create({
      data: {
        apporteurId: id,
        siren,
        statut: "reservee",
        denomination: "Atelier Démo",
        personneNom: "x",
        personneEmail: "x",
        recueAt: MAINTENANT,
        protegeeJusquAt: new Date("2027-07-10T10:00:00.000Z"),
      },
      select: { id: true },
    });
    await prisma.presentationEtablissement.create({
      data: { presentationId: p.id, siret, entreprise: false },
    });
    return p.id;
  }

  async function devis(clientId: string, signeLe: Date = EMISE): Promise<string> {
    const d = await prisma.devis.create({
      data: {
        numero: `T-DEV-${frais()}`,
        clientId,
        statut: "accepte",
        acceptedAt: signeLe,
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
    const siens = { apporteurId: { in: cree.apporteurs } };
    const pres = await prisma.presentationEntreprise.findMany({
      where: siens,
      select: { id: true },
    });
    await prisma.presentationEtablissement.deleteMany({
      where: { presentationId: { in: pres.map((p) => p.id) } },
    });
    await prisma.presentationEntreprise.deleteMany({ where: siens });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: cree.apporteurs } } });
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

  it("devis signé après la transmission d'une page : à juger ; signé avant : déjà connue", async () => {
    const c = await client();
    const mienne = await presentation(c.siren, `${c.siren}00011`);
    await presentation(c.siren, `${c.siren}00029`);
    const d = await devis(c.id, new Date("2024-03-01T10:00:00.000Z"));
    await facture(c.id, d, 30_000, "payee");

    const lire = (ouverteAt: Date) =>
      sig.lireSignalements(c.siren, MAINTENANT, mienne, undefined, { ouverteAt });
    const apres = await lire(new Date("2024-02-01T10:00:00.000Z"));
    // L'autre apporteur reste signalé ; ma propre présentation ne l'est pas.
    expect(apres.filter((s) => s.type === "deja_presentee")).toHaveLength(1);
    expect(apres.some(sig.signalementDejaConnue)).toBe(false);
    expect(apres).toContainEqual({
      type: "devis_signe_non_facture",
      nombre: 1,
      posterieurA: new Date("2024-02-01T10:00:00.000Z"),
    });

    const avant = await lire(new Date("2024-04-01T10:00:00.000Z"));
    expect(avant).toContainEqual({ type: "devis_signe_non_facture", nombre: 1 });
    expect(avant.some(sig.signalementDejaConnue)).toBe(true);
  });

  it("extension : l'établissement au solde annulé par avoir reste hors de l'attribution", async () => {
    const c = await client();
    const siret = (n: string) => `${c.siren}${n}`;
    const annule = await prisma.client.update({
      where: { id: c.id },
      data: { siret: siret("00037") },
    });
    const solde = await prisma.client.create({
      data: {
        numero: `T-CLI-${frais()}`,
        raisonSociale: "test-solde-avoir",
        siren: c.siren,
        siret: siret("00045"),
      },
    });
    cree.clients.push(solde.id);
    for (const [clientId, avecAvoir] of [
      [annule.id, true],
      [solde.id, false],
    ] as const) {
      const d = await devis(clientId);
      await facture(clientId, d, 30_000, "payee");
      const f = await facture(clientId, d, 70_000, "emise");
      if (avecAvoir) await facture(clientId, null, -70_000, "emise", { avoirDeId: f });
    }
    const mienne = await presentation(c.siren, siret("00011"));
    await presentation(c.siren, siret("00029"));

    const { exclusionsDeLExtension } =
      await import("@/features/apporteurs-reseau/etablissement-presentation");
    const x = await exclusionsDeLExtension(mienne, MAINTENANT);
    expect(x?.exclusions.sort((a, b) => a.siret.localeCompare(b.siret))).toEqual([
      { siret: siret("00029"), raison: "attribué à un autre apporteur" },
      { siret: siret("00037"), raison: "solde annulé par avoir" },
    ]);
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
