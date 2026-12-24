/**
 * AU32 — `genererAvoirFacture` contre un VRAI Postgres : le verrou de la facture d'origine et le
 * solde par avoir.
 *
 *   (1) un avoir et un encaissement simultanés : aucun interblocage, la facture finit soldée ;
 *   (2) deux avoirs simultanés : aucun interblocage, un seul passe, l'autre est refusé.
 *
 * La simultanéité n'est pas laissée au hasard : une transaction témoin retient la facture jusqu'à
 * ce que les écrivains attendent un verrou, puis les relâche.
 *
 * Joué par Gate D (`ci.yml`). Sans `DATABASE_URL`, ce fichier ÉCHOUE — il ne se saute pas.
 */
import { randomBytes, randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { PrismaClient, type Prisma } from "../../../prisma/generated/client";
import {
  enregistrerPaiementFacture,
  genererAvoirFacture,
} from "../../../src/server/qualiopi/financements/facture-libre";

// `_guards` (chargé par `site-settings`) tire next-auth, introuvable sous Vitest.
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(),
  requireHabilitation: vi.fn(),
  logQualiopiActivity: vi.fn(),
}));
// Identité de l'organisme et PDF : hors sujet ici (aucune donnée réelle, aucun rendu).
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: vi.fn(async () => ({})),
}));
vi.mock("@/server/qualiopi/documents/conformite", () => ({ assertOrganismeComplet: vi.fn() }));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({
  generateDocument: vi.fn(async () => {
    throw new Error("pas de PDF dans ce test");
  }),
}));
vi.mock("@/server/qualiopi/financements/transmission-remboursement-opco", () => ({
  preparerTransmissionRemboursementOpco: vi.fn(),
}));

const URL_BASE = process.env.DATABASE_URL;
if (!URL_BASE || URL_BASE.includes("stub.invalid")) {
  throw new Error(
    "[avoir-solde] DATABASE_URL absente ou stub : ce test exige un vrai Postgres migré (Gate D).",
  );
}

// Ce fichier VIDE `partners_sync_outbox` : seulement contre une base locale (celle de Gate D
// est le service Postgres de la CI, joint par `localhost`).
const hote = new URL(URL_BASE).hostname;
if (!["localhost", "127.0.0.1", "[::1]"].includes(hote)) {
  throw new Error(
    `[avoir-solde] hôte « ${hote} » refusé : ce test vide partners_sync_outbox, base locale seulement.`,
  );
}

const prisma = new PrismaClient();
const marque = `IT-AVS-${randomUUID().slice(0, 8)}`;
const jour = (j: string) => new Date(`2026-10-${j}T10:00:00Z`);
let adminId = "";
let clientId = "";
let rang = 0;

/** Facture factice de 1 000 centimes HT, 1 200 TTC, émise. */
async function facture(): Promise<string> {
  const f = await prisma.factureFormation.create({
    data: {
      numero: `${marque}-${++rang}`,
      activite: "audit",
      clientId,
      destinataire: "entreprise",
      destinataireNom: "Société Factice",
      montantHtCents: 1000,
      montantTvaCents: 200,
      montantTtcCents: 1200,
      tvaExoneree: false,
      regimeTva: "assujetti",
      lignes: [
        { designation: "Prestation", quantite: 1, prixUnitaireHtCents: 1000, tauxTvaPercent: 20 },
      ],
      statut: "emise",
      emiseAt: jour("01"),
    },
  });
  return f.id;
}

const encaisser = (factureId: string, montantCents: number, j: string) =>
  enregistrerPaiementFacture({
    factureId,
    montantCents,
    paidAt: jour(j),
    mode: "manual_wire",
    recordedByAdminId: adminId,
  });

const avoir = (factureId: string, montantPartielHtCents: number) =>
  genererAvoirFacture({ factureId, montantPartielHtCents, motif: "essai" });

const lue = (id: string) => prisma.factureFormation.findUniqueOrThrow({ where: { id } });
const issuesDe = (issues: PromiseSettledResult<unknown>[]) =>
  issues.map((i) => (i.status === "rejected" ? String(i.reason) : "ok"));
const retenir = (id: string) => (tx: Prisma.TransactionClient) =>
  tx.$queryRaw`SELECT id FROM "factures_formation" WHERE id = ${id}::uuid FOR UPDATE`;

async function enAttenteDeVerrou(combien: number): Promise<void> {
  await vi.waitFor(
    async () => {
      const [r] = await prisma.$queryRaw<{ n: number }[]>`
        SELECT count(*)::int AS n FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'`;
      expect(r!.n).toBeGreaterThanOrEqual(combien);
    },
    { timeout: 4000, interval: 25 },
  );
}

/** Tient une transaction ouverte sur `prise` tant que `pendant` n'a pas rendu la main. */
async function enRetenant(
  prise: (tx: Prisma.TransactionClient) => Promise<unknown>,
  pendant: () => Promise<void>,
): Promise<void> {
  let prisEnMain!: () => void;
  let relacher!: () => void;
  const pris = new Promise<void>((r) => (prisEnMain = r));
  const fin = new Promise<void>((r) => (relacher = r));
  const temoin = prisma.$transaction(
    async (tx) => {
      await prise(tx);
      prisEnMain();
      await fin;
    },
    { timeout: 30_000 },
  );
  await Promise.race([pris, temoin]);
  try {
    await pendant();
  } finally {
    relacher();
    await temoin;
  }
}

beforeAll(async () => {
  const admin = await prisma.adminUser.create({
    data: {
      email: `${marque.toLowerCase()}@exemple.test`,
      name: "Compte factice",
      passwordHash: "x",
    },
  });
  adminId = admin.id;
  const client = await prisma.client.create({
    data: { numero: marque, raisonSociale: "Société Factice", siren: "123456782" },
  });
  clientId = client.id;
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe('TRUNCATE "partners_sync_outbox"');
});

afterAll(async () => {
  vi.unstubAllEnvs();
  const siennes = { clientId };
  await prisma.payment.deleteMany({ where: { factureFormation: siennes } });
  await prisma.factureFormation.deleteMany({ where: { ...siennes, avoirDeId: { not: null } } });
  await prisma.factureFormation.deleteMany({ where: siennes });
  await prisma.client.deleteMany({ where: { id: clientId } });
  await prisma.adminUser.deleteMany({ where: { id: adminId } });
  await prisma.$executeRawUnsafe('TRUNCATE "partners_sync_outbox"');
  await prisma.$disconnect();
});

describe.each([
  ["ouvert", "true"],
  ["fermé", "false"],
])("canal Partners %s", (_nom, ouvert) => {
  beforeAll(() => {
    vi.stubEnv("PARTNERS_SYNC_ENABLED", ouvert);
    vi.stubEnv("PARTNERS_SYNC_SECRET", randomBytes(32).toString("hex"));
    vi.stubEnv("PARTNERS_RELECTURE_SECRET", randomBytes(32).toString("hex"));
    vi.stubEnv("PARTNERS_SYNC_URL", "https://partners.exemple.test/api/webhooks/axionia");
  });

  it("avoir après un encaissement partiel : la facture passe `payee`, datée de l'avoir", async () => {
    const id = await facture();
    await encaisser(id, 720, "12");
    const avant = Date.now();
    await avoir(id, 400);
    const f = await lue(id);
    expect(f.statut).toBe("payee");
    expect(f.paidAt!.getTime()).toBeGreaterThanOrEqual(avant);
  });

  it("avoir et encaissement simultanés : aucun interblocage, la facture finit soldée", async () => {
    const id = await facture();
    let deux!: Promise<PromiseSettledResult<unknown>[]>;
    await enRetenant(retenir(id), async () => {
      deux = Promise.allSettled([avoir(id, 400), encaisser(id, 720, "12")]);
      await enAttenteDeVerrou(2);
    });

    expect(issuesDe(await deux)).toEqual(["ok", "ok"]);
    const f = await lue(id);
    expect(f.statut).toBe("payee");
    expect(f.paidAt).not.toBeNull();
  });

  it("deux avoirs simultanés : aucun interblocage, un seul passe, l'autre est refusé", async () => {
    const id = await facture();
    await encaisser(id, 600, "12");
    let deux!: Promise<PromiseSettledResult<unknown>[]>;
    await enRetenant(retenir(id), async () => {
      deux = Promise.allSettled([avoir(id, 200), avoir(id, 300)]);
      await enAttenteDeVerrou(2);
    });

    expect(issuesDe(await deux).sort()).toEqual([
      "Error: Un autre avoir vient d'être émis sur cette facture : recharger la page et recommencer.",
      "ok",
    ]);
    expect(await prisma.factureFormation.count({ where: { avoirDeId: id } })).toBe(1);
    expect((await lue(id)).statut).toBe("partiellement_payee");
  });
});
