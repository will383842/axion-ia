/**
 * Indicateurs des apporteurs vers le CRM contre un vrai Postgres : calcul réel des ventes (acompte,
 * solde, avoir), éligibilité et écriture de la seule empreinte. Le réseau (`fetch`) est une doublure.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/partners-sync/reseau-indicateurs-postgres.spec.ts
 *
 * Sème ses propres lignes et les supprime. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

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

// Les lignes ignorées lèvent une alerte : hors sujet ici, et elle attendrait un Redis.
vi.mock("@/server/crm-sync/alerts", () => ({ alertCrmSync: vi.fn(async () => undefined) }));

describe.skipIf(!jetable)("indicateurs vers le CRM sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let balayer: typeof import("@/server/crm-sync/reseau-indicateurs").balayerIndicateursReseau;
  const apporteurId = randomUUID();
  const clientId = randomUUID();
  const devisId = randomUUID();
  const acompte = randomUUID();
  const solde = randomUUID();
  const avoir = randomUUID();
  const ACQUITTE = new Date("2027-01-05T10:00:00.000Z");
  const envoyes: Record<string, unknown>[] = [];

  beforeAll(async () => {
    vi.stubEnv("CRM_SYNC_ENABLED", "true");
    vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "true");
    vi.stubEnv("CRM_SYNC_RESEAU_INDICATEURS_ENABLED", "true");
    vi.stubEnv(
      "CRM_RESEAU_URL",
      "https://crm.exemple.invalid/api/internal/partners/v1/reseau-apporteur-synchro",
    );
    vi.stubEnv("CRM_RESEAU_KID", "kid-1");
    vi.stubEnv("CRM_RESEAU_SECRET", "x".repeat(40));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        const corps = JSON.parse(init.body as string) as Record<string, unknown>;
        // La base de test peut porter d'autres apporteurs : seul le nôtre est acquitté.
        const notre = corps["reference_externe"] === `site:apporteur:${apporteurId}`;
        if (notre) envoyes.push(corps);
        const resultat = notre ? "cree" : "ignore";
        return new Response(JSON.stringify({ ok: true, resultat }), { status: 200 });
      }),
    );
    ({ prisma } = await import("@/lib/prisma"));
    ({ balayerIndicateursReseau: balayer } = await import("@/server/crm-sync/reseau-indicateurs"));

    await prisma.apporteurReseau.create({
      data: {
        id: apporteurId,
        prenom: "Alex",
        nom: "Essai",
        email: `${apporteurId}@exemple.invalid`,
        emailHash: apporteurId,
        statut: "signe",
        adresse: "1 rue de l'Essai, 38000 Grenoble",
        signeParSocieteAt: new Date("2026-01-02T10:00:00Z"),
        contratSigneCle: "essai/contrat.pdf",
      },
    });
    await prisma.crmReseauSynchro.create({
      data: { apporteurId, acquitteLe: ACQUITTE, emisLe: ACQUITTE, version: 1 },
    });
    await prisma.client.create({
      data: { id: clientId, numero: `CLI-${clientId.slice(0, 8)}`, raisonSociale: "Essai" },
    });
    await prisma.devis.create({
      data: {
        id: devisId,
        numero: `DEV-${devisId.slice(0, 8)}`,
        clientId,
        montantTotalHtCents: 100_000,
        lignes: [{ designation: "Formation", quantite: 1, prixUnitaireHtCents: 100_000 }],
        mentionTva: "essai",
        dateValidite: new Date("2026-12-31T00:00:00Z"),
      },
    });
    for (const [id, montantHtCents, avoirDeId, paidAt] of [
      [acompte, 30_000, null, "2026-06-05T10:00:00Z"],
      [solde, 70_000, null, "2026-07-14T23:30:00Z"],
      [avoir, -20_000, solde, null],
    ] as const) {
      await prisma.factureFormation.create({
        data: {
          id,
          numero: `FAC-${id.slice(0, 8)}`,
          clientId,
          destinataire: "entreprise",
          destinataireNom: "Essai",
          montantHtCents,
          statut: avoirDeId ? "emise" : "payee",
          devisId: avoirDeId ? null : devisId,
          avoirDeId,
          emiseAt: new Date("2026-06-01T10:00:00Z"),
          paidAt: paidAt ? new Date(paidAt) : null,
        },
      });
    }
    await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: solde,
        activite: "formation",
        factureHtCents: 1,
        statut: "due",
      },
    });
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    if (!prisma) return;
    await prisma.commissionApporteur.deleteMany({ where: { apporteurId } });
    await prisma.factureFormation.deleteMany({ where: { id: avoir } });
    await prisma.factureFormation.deleteMany({ where: { id: { in: [acompte, solde] } } });
    await prisma.devis.deleteMany({ where: { id: devisId } });
    await prisma.client.deleteMany({ where: { id: clientId } });
    await prisma.crmReseauSynchro.deleteMany({ where: { apporteurId } });
    await prisma.apporteurReseau.deleteMany({ where: { id: apporteurId } });
    await prisma.$disconnect();
  });

  it("acompte + solde + avoir : une vente, CA net, au jour du solde ; puis plus rien", async () => {
    const suivi = () => prisma.crmReseauSynchro.findUniqueOrThrow({ where: { apporteurId } });
    const avant = await suivi();
    const maintenant = new Date("2027-01-06T12:00:00.000Z");
    // Le plafond d'un passage peut être pris par d'autres lignes : ignorées, elles passent ensuite
    // derrière la nôtre. On rejoue donc tant qu'elle n'est pas partie.
    let fini = false;
    for (let tour = 0; tour < 50 && !fini; tour += 1) {
      const bilan = await balayer(maintenant);
      expect(bilan.arret).toBeNull();
      fini = envoyes.length > 0 || bilan.envoyes === 0;
    }
    expect(fini, "indicateurs toujours pas partis après 50 tours").toBe(true);
    expect(envoyes).toHaveLength(1);
    expect(envoyes[0]).toMatchObject({
      departement: "38",
      cooptations: 0,
      ventes: [{ jour: "2026-07-15", nombre: 1, ca_centimes: 80_000 }],
    });
    const apres = await suivi();
    expect(apres.empreinteIndicateurs).toMatch(/^2027-W01:[0-9a-f]{40}$/);
    expect({ ...apres, empreinteIndicateurs: null, updatedAt: null }).toEqual({
      ...avant,
      updatedAt: null,
    });
    await balayer(maintenant);
    expect(envoyes).toHaveLength(1);
  });
});
