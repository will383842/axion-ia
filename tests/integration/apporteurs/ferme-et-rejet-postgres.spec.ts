/**
 * 3-G2 (entreprise fermée entre l'autofacture et le virement),
 * CONTRE UN VRAI POSTGRES. Montants inventés. REFUSE de tourner contre une base non jetable.
 *
 *     pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/ferme-et-rejet-postgres.spec.ts
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  const brut = process.env["DATABASE_URL"];
  if (!brut) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  const u = new URL(brut);
  const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
  const hoteAdmis = ["localhost", "127.0.0.1", "postgres"].includes(u.hostname);
  if (!hoteAdmis || !(/test/i.test(base) || base === "axion_ia_ci"))
    throw new Error(`REFUS : base non jetable (hôte « ${u.hostname} », base « ${base} »).`);
});

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  active: true,
  alertes: [] as Array<{ code: string; jobId: string }>,
  envoyes: new Set<string>(),
}));

vi.mock("@/server/queue/queues", () => ({
  emailsQueue: { getJob: async () => null },
  enqueueEmail: async (
    _g: string,
    _d: string,
    _l: string,
    payload: { code?: string },
    o: { jobId: string },
  ) => {
    h.alertes.push({ code: payload.code ?? "", jobId: o.jobId });
    h.envoyes.add(o.jobId);
    return { enqueued: true };
  },
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: () => undefined }));
vi.mock("@/features/apporteurs-reseau/commissions", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  dejaEnvoye: async (jobId: string) => h.envoyes.has(jobId),
}));
vi.mock("@/features/apporteurs-reseau/envois", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  envoyerConfirmationVirement: async () => "envoye",
}));
vi.mock("@/features/apporteurs-reseau/annuaire", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  lireEntrepriseParSiren: async (siren: string) => ({
    ok: true,
    entreprise: { siren, active: h.active, francaise: true, naf: "7022Z" },
  }),
}));

import { encryptPii } from "../../../src/lib/pii-crypto";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { prisma } from "../../../src/lib/prisma";
import {
  marquerVerse,
  oublierCacheRegistre,
  signalerEntreprisesFermeesAvantVirement,
} from "../../../src/features/apporteurs-reseau/facturation";

const PREFIXE = "Ferme-rejet-";
const apporteurs: string[] = [];
const factures: string[] = [];

async function semerApporteur(): Promise<string> {
  const court = randomUUID().slice(0, 8);
  const email = `${PREFIXE}${court}@example.test`;
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Test")!,
      nom: encryptPii(court)!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: "signe",
      telephone: encryptPii("0102030405")!,
      siren: "987654324",
      denomination: `${PREFIXE}${court}`,
      adresse: "1 rue de l'Essai, 75001 Paris",
      statutJuridique: "micro_entrepreneur",
      regimeTva: "franchise_293b",
      iban: encryptPii("FR7630006000011234567890189")!,
      signeParApporteurAt: new Date(),
      signeParSocieteAt: new Date(),
      signatureApporteur: { version: "2.6", nom: `Test ${court}` },
    },
    select: { id: true },
  });
  apporteurs.push(a.id);
  return a.id;
}

/** Une facture client « payée », avec ses encaissements (montants inventés). */
async function semerFacture(encaissements: number[], ttc = 120_000): Promise<string> {
  const f = await prisma.factureFormation.create({
    data: {
      numero: `${PREFIXE}${randomUUID().slice(0, 12)}`,
      destinataire: "entreprise",
      destinataireNom: `${PREFIXE}client`,
      montantHtCents: 100_000,
      montantTtcCents: ttc,
      statut: "payee",
      emiseAt: new Date(),
      paidAt: new Date(),
    },
    select: { id: true },
  });
  factures.push(f.id);
  for (const amountCents of encaissements)
    await prisma.payment.create({
      data: {
        factureFormationId: f.id,
        provider: "manual_check",
        mode: "cheque",
        amountCents,
        type: "balance",
        status: "succeeded",
        paidAt: new Date(),
      },
    });
  return f.id;
}

async function semerCommission(
  apporteurId: string,
  factureId: string,
  autofacture = true,
): Promise<string> {
  const c = await prisma.commissionApporteur.create({
    data: {
      apporteurId,
      factureId,
      activite: "formation",
      factureHtCents: 100_000,
      montantCents: 10_000,
      statut: "due",
      ...(autofacture
        ? {
            autofactureNumero: `AXI-APP-2099-${randomUUID().slice(0, 8)}`,
            autofactureEmiseAt: new Date(),
          }
        : {}),
    },
    select: { id: true },
  });
  return c.id;
}

const ligne = (id: string) => prisma.commissionApporteur.findUniqueOrThrow({ where: { id } });

async function nettoyer() {
  await prisma.commissionApporteur.deleteMany({ where: { apporteurId: { in: apporteurs } } });
  await prisma.payment.deleteMany({ where: { factureFormationId: { in: factures } } });
  await prisma.factureFormation.deleteMany({ where: { id: { in: factures } } });
  await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
  apporteurs.length = 0;
  factures.length = 0;
}

beforeEach(() => {
  h.active = true;
  h.alertes.length = 0;
  h.envoyes.clear();
  oublierCacheRegistre();
});
afterEach(async () => {
  await nettoyer();
});
afterAll(async () => prisma.$disconnect());

describe("3-G2 : entreprise fermée entre l'autofacture et le virement", () => {
  it("une alerte, une seule, et le virement n'est pas bloqué", async () => {
    const a = await semerApporteur();
    const c = await semerCommission(a, await semerFacture([120_000]));
    expect(await signalerEntreprisesFermeesAvantVirement()).toBe(0);

    h.active = false;
    oublierCacheRegistre();
    expect(await signalerEntreprisesFermeesAvantVirement()).toBe(1);
    expect(await signalerEntreprisesFermeesAvantVirement()).toBe(0);
    expect(h.alertes.map((x) => x.code)).toEqual(["apporteur_entreprise_fermee_avant_virement"]);

    expect((await marquerVerse(a)).ok).toBe(true);
    expect((await ligne(c)).statut).toBe("versee");
  });
});
