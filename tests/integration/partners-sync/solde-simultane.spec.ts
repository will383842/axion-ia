/**
 * Refaire un solde — deux demandes « solde » simultanées sur le même devis, contre un VRAI Postgres :
 * une seule facture. Seul un vrai verrou le prouve (un faux client ne sérialise rien).
 *
 * La simultanéité n'est pas laissée au hasard : une transaction témoin tient le verrou consultatif
 * du devis jusqu'à ce que les deux demandes l'attendent, chacune ayant déjà lu « aucune facture ».
 *
 * Joué par Gate D (`ci.yml`). Sans `DATABASE_URL`, ce fichier ÉCHOUE — il ne se saute pas.
 */
import { randomBytes, randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { PrismaClient } from "../../../prisma/generated/client";
import {
  apercuFactureDepuisDevisAction,
  genererFactureDepuisDevisAction,
} from "../../../src/server/actions/qualiopi/facturation-hub";

vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(),
  requireHabilitation: vi.fn().mockResolvedValue({ userId: "adm", role: "super_admin" }),
  logQualiopiActivity: vi.fn(),
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
// Identité de l'organisme et PDF : hors sujet ici.
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: vi.fn().mockResolvedValue({}),
}));
vi.mock("@/server/qualiopi/documents/conformite", () => ({ assertOrganismeComplet: vi.fn() }));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({
  generateDocument: vi.fn().mockRejectedValue(new Error("pas de PDF en test")),
}));
vi.mock("@/server/qualiopi/financements/transmission-remboursement-opco", () => ({
  preparerTransmissionRemboursementOpco: vi.fn(),
}));

const URL_BASE = process.env.DATABASE_URL;
if (!URL_BASE || URL_BASE.includes("stub.invalid")) {
  throw new Error(
    "[solde-simultane] DATABASE_URL absente ou stub : ce test exige un vrai Postgres migré.",
  );
}
const hote = new URL(URL_BASE).hostname;
if (!["localhost", "127.0.0.1", "[::1]"].includes(hote)) {
  throw new Error(`[solde-simultane] hôte « ${hote} » refusé : base locale jetable seulement.`);
}

const prisma = new PrismaClient();
const marque = `IT-SOLDE-${randomUUID().slice(0, 8)}`;
let clientId = "";
let devisId = "";

beforeAll(async () => {
  const client = await prisma.client.create({
    data: { numero: marque, raisonSociale: "Société Factice", siren: "123456782" },
  });
  clientId = client.id;
  const devis = await prisma.devis.create({
    data: {
      numero: marque,
      clientId,
      activite: "audit",
      statut: "accepte",
      lignes: [{ designation: "L", quantite: 1, prixUnitaireHtCents: 100000 }],
      montantTotalHtCents: 100000,
      mentionTva: "TVA",
      dateValidite: new Date("2030-01-01T00:00:00Z"),
    },
  });
  devisId = devis.id;
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await prisma.factureFormation.deleteMany({ where: { devisId } });
  await prisma.devis.deleteMany({ where: { id: devisId } });
  await prisma.client.deleteMany({ where: { id: clientId } });
  await prisma.$executeRawUnsafe('TRUNCATE "partners_sync_outbox"');
  await prisma.$disconnect();
});

describe.each([
  ["ouvert", "true"],
  ["fermé", "false"],
])("canal Partners %s", (_nom, ouvert) => {
  beforeAll(async () => {
    vi.stubEnv("PARTNERS_SYNC_ENABLED", ouvert);
    vi.stubEnv("PARTNERS_SYNC_SECRET", randomBytes(32).toString("hex"));
    vi.stubEnv("PARTNERS_RELECTURE_SECRET", randomBytes(32).toString("hex"));
    vi.stubEnv("PARTNERS_SYNC_URL", "https://partners.exemple.test/api/webhooks/axionia");
    await prisma.factureFormation.deleteMany({ where: { devisId } });
  });

  it("deux « solde » simultanés : une seule facture, l'autre est invitée à recharger", async () => {
    let relacher!: () => void;
    let pris!: () => void;
    const tenu = new Promise<void>((r) => (pris = r));
    const fin = new Promise<void>((r) => (relacher = r));
    const temoin = prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`facturation-devis:${devisId}`}))`;
        pris();
        await fin;
      },
      { timeout: 30_000 },
    );
    await Promise.race([tenu, temoin]);

    // Ce que l'écran confirme : 1 000 € HT, TVA à 20 %.
    const confirmee = {
      devisId,
      nature: "solde",
      montantHtConfirmeCents: 100_000,
      montantTtcConfirmeCents: 120_000,
      dejaFactureConfirmeCents: 0,
    };
    const demandes = Promise.all([
      genererFactureDepuisDevisAction(confirmee),
      genererFactureDepuisDevisAction(confirmee),
    ]);
    try {
      await vi.waitFor(
        async () => {
          const [r] = await prisma.$queryRaw<{ n: number }[]>`
            SELECT count(*)::int AS n FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock'`;
          expect(r!.n).toBeGreaterThanOrEqual(2);
        },
        { timeout: 4000, interval: 25 },
      );
    } finally {
      relacher();
      await temoin;
    }

    const issues = await demandes;
    expect(issues.filter((i) => "data" in i)).toHaveLength(1);
    expect(issues.find((i) => "error" in i)).toMatchObject({
      error: expect.stringContaining("rechargez la page"),
    });
    expect(await prisma.factureFormation.count({ where: { devisId } })).toBe(1);
  });

  it("un acompte confirmé ne sert qu'une fois : rejoué tel quel, il n'émet rien de plus", async () => {
    await prisma.factureFormation.deleteMany({ where: { devisId } });
    const demande = { devisId, nature: "acompte", acomptePercent: 30 };
    const apercu = await apercuFactureDepuisDevisAction(demande);
    if (!("data" in apercu)) throw new Error(apercu.error);
    const confirmee = {
      ...demande,
      montantHtConfirmeCents: apercu.data.htCents,
      montantTtcConfirmeCents: apercu.data.ttcCents,
      dejaFactureConfirmeCents: apercu.data.dejaFactureHtCents,
    };
    expect(await genererFactureDepuisDevisAction(confirmee)).toHaveProperty("data");
    // Second onglet, ou envoi rejoué après la première facture : même HT, même TTC.
    expect(await genererFactureDepuisDevisAction(confirmee)).toMatchObject({
      error: expect.stringContaining("rechargez la page"),
    });
    expect(await prisma.factureFormation.count({ where: { devisId } })).toBe(1);

    // Un second acompte confirmé sur l'écran à jour reste possible.
    const suivant = await apercuFactureDepuisDevisAction(demande);
    if (!("data" in suivant)) throw new Error(suivant.error);
    expect(suivant.data.dejaFactureHtCents).toBe(30_000);
    expect(
      await genererFactureDepuisDevisAction({
        ...confirmee,
        dejaFactureConfirmeCents: suivant.data.dejaFactureHtCents,
      }),
    ).toHaveProperty("data");
  });
});
