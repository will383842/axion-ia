/**
 * AU32 — `enregistrerPaiementFacture` contre un VRAI Postgres : ce qu'un faux client ne peut pas
 * prouver, le VERROU de la facture.
 *
 *   (1) deux encaissements simultanés, canal Partners ouvert ET fermé : aucun interblocage, la
 *       facture finit soldée, à la bonne date ;
 *   (2) un encaissement pendant qu'un avoir s'écrit attend sa validation et le voit.
 *
 * La simultanéité n'est pas laissée au hasard : une transaction témoin retient la facture jusqu'à
 * ce que les écrivains attendent un verrou, puis les relâche.
 *
 * Joué par Gate D (`ci.yml`). Sans `DATABASE_URL`, ce fichier ÉCHOUE — il ne se saute pas.
 */
import { randomBytes, randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { PrismaClient, type Prisma } from "../../../prisma/generated/client";
import { enregistrerPaiementFacture } from "../../../src/server/qualiopi/financements/facture-libre";

// `_guards` (chargé par `site-settings`) tire next-auth, introuvable sous Vitest.
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(),
  requireHabilitation: vi.fn(),
  logQualiopiActivity: vi.fn(),
}));
// Après la transaction, hors sujet ici (PDF, envoi).
vi.mock("@/server/qualiopi/financements/transmission-remboursement-opco", () => ({
  preparerTransmissionRemboursementOpco: vi.fn(),
}));

const URL_BASE = process.env.DATABASE_URL;
if (!URL_BASE || URL_BASE.includes("stub.invalid")) {
  throw new Error(
    "[encaissements] DATABASE_URL absente ou stub : ce test exige un vrai Postgres migré (Gate D).",
  );
}

// Ce fichier VIDE `partners_sync_outbox` : seulement contre une base locale (celle de Gate D
// est le service Postgres de la CI, joint par `localhost`).
const hote = new URL(URL_BASE).hostname;
if (!["localhost", "127.0.0.1", "[::1]"].includes(hote)) {
  throw new Error(
    `[encaissements] hôte « ${hote} » refusé : ce test vide partners_sync_outbox, base locale seulement.`,
  );
}

const prisma = new PrismaClient();
const marque = `IT-AU32-${randomUUID().slice(0, 8)}`;
const jour = (j: string) => new Date(`2026-10-${j}T10:00:00Z`);
let adminId = "";
let clientId = "";
let rang = 0;

/** Facture factice de 1 000 centimes TTC, émise. */
async function facture(): Promise<string> {
  const f = await prisma.factureFormation.create({
    data: {
      numero: `${marque}-${++rang}`,
      activite: "audit",
      clientId,
      destinataire: "entreprise",
      destinataireNom: "Société Factice",
      montantHtCents: 1000,
      montantTtcCents: 1000,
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
  const siennes = { numero: { startsWith: marque } };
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

  it("deux encaissements simultanés : aucun interblocage, soldée à la date du second paiement", async () => {
    const id = await facture();
    let deux!: Promise<PromiseSettledResult<{ statut: string }>[]>;
    await enRetenant(
      (tx) => tx.$queryRaw`SELECT id FROM "factures_formation" WHERE id = ${id}::uuid FOR UPDATE`,
      async () => {
        deux = Promise.allSettled([encaisser(id, 400, "20"), encaisser(id, 600, "05")]);
        await enAttenteDeVerrou(2);
      },
    );

    const issues = await deux;
    expect(issues.map((i) => (i.status === "rejected" ? String(i.reason) : "ok"))).toEqual([
      "ok",
      "ok",
    ]);
    expect(issues.map((i) => i.status === "fulfilled" && i.value.statut).sort()).toEqual([
      "partiellement_payee",
      "payee",
    ]);
    const f = await prisma.factureFormation.findUniqueOrThrow({ where: { id } });
    expect([f.statut, f.paidAt]).toEqual(["payee", jour("20")]);
    expect(await prisma.payment.count({ where: { factureFormationId: id } })).toBe(2);
    expect(await prisma.partnersSyncOutbox.count()).toBe(ouvert === "true" ? 2 : 0);
  });

  it("encaissement contre avoir : l'encaissement attend l'avoir et le déduit du dû", async () => {
    const id = await facture();
    let paiement!: ReturnType<typeof encaisser>;
    await enRetenant(
      (tx) =>
        tx.factureFormation.create({
          data: {
            numero: `${marque}-AVO-${++rang}`,
            clientId,
            avoirDeId: id,
            destinataire: "entreprise",
            destinataireNom: "Société Factice",
            montantHtCents: -400,
            montantTtcCents: -400,
            statut: "emise",
          },
        }),
      async () => {
        paiement = encaisser(id, 600, "12");
        await enAttenteDeVerrou(1);
      },
    );

    await expect(paiement).resolves.toMatchObject({ statut: "payee", resteACents: 0 });
    const f = await prisma.factureFormation.findUniqueOrThrow({ where: { id } });
    expect([f.statut, f.paidAt]).toEqual(["payee", jour("12")]);
  });
});

describe("trop-perçu confirmé deux fois (facture déjà soldée)", () => {
  const envoyer = (factureId: string, encaisseCents: number) =>
    enregistrerPaiementFacture({
      factureId,
      montantCents: 500,
      paidAt: jour("15"),
      mode: "manual_wire",
      recordedByAdminId: adminId,
      gardeTropPercu: { confirme: { resteCents: 0, encaisseCents } },
    });

  it("deux envois simultanés ou rejoués : un seul encaissement ; un second versement reste possible", async () => {
    const id = await facture();
    await encaisser(id, 1000, "05");
    let deux!: Promise<PromiseSettledResult<unknown>[]>;
    await enRetenant(
      (tx) => tx.$queryRaw`SELECT id FROM "factures_formation" WHERE id = ${id}::uuid FOR UPDATE`,
      async () => {
        deux = Promise.allSettled([envoyer(id, 1000), envoyer(id, 1000)]);
        await enAttenteDeVerrou(2);
      },
    );
    expect((await deux).map((i) => i.status).sort()).toEqual(["fulfilled", "rejected"]);
    const nb = () => prisma.payment.count({ where: { factureFormationId: id } });
    expect(await nb()).toBe(2);
    await expect(envoyer(id, 1000)).rejects.toMatchObject({ tropPercu: { encaisseCents: 1500 } });
    // Un vrai second versement identique : confirmé sur le nouveau total, il passe.
    await envoyer(id, 1500);
    expect(await nb()).toBe(3);
  });
});
