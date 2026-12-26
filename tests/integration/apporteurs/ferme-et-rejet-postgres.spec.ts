/**
 * 3-G2 (entreprise fermée entre l'autofacture et le virement) et 3-G3 (encaissement rejeté),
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
  lireEncaissementsRejetables,
  marquerVerse,
  oublierCacheRegistre,
  rejeterEncaissement,
  signalerEntreprisesFermeesAvantVirement,
} from "../../../src/features/apporteurs-reseau/facturation";

const PREFIXE = "Ferme-rejet-";
const apporteurs: string[] = [];
const factures: string[] = [];
const ACTEUR = null as unknown as string;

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

const paiementDe = async (factureId: string) =>
  (await prisma.payment.findFirstOrThrow({
    where: { factureFormationId: factureId, status: "succeeded" },
    orderBy: { amountCents: "asc" },
  }))!.id;

const ligne = (id: string) => prisma.commissionApporteur.findUniqueOrThrow({ where: { id } });
const facture = (id: string) => prisma.factureFormation.findUniqueOrThrow({ where: { id } });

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
  process.env["APPORTEUR_ENCAISSEMENT_REJETE_ENABLED"] = "true";
});
afterEach(async () => {
  delete process.env["APPORTEUR_ENCAISSEMENT_REJETE_ENABLED"];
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

describe("3-G3 : encaissement rejeté", () => {
  const rejeter = async (factureId: string, motif = "Chèque revenu impayé") =>
    rejeterEncaissement({ paymentId: await paiementDe(factureId), motif, acteurId: ACTEUR });

  it("facture rouverte, commission suspendue, rien n'est versé", async () => {
    const a = await semerApporteur();
    const f = await semerFacture([120_000]);
    const c = await semerCommission(a, f);
    expect((await lireEncaissementsRejetables()).length).toBeGreaterThan(0);

    const r = await rejeter(f);
    expect(r).toMatchObject({ ok: true, factureRouverte: true, suspendues: 1, versees: 0 });
    expect(await facture(f)).toMatchObject({ statut: "en_retard", paidAt: null });
    expect((await ligne(c)).litigeDepuis).not.toBeNull();
    expect((await ligne(c)).litigeMotif).toContain("[encaissement rejeté]");
    expect((await marquerVerse(a)).ok).toBe(false);
    expect((await ligne(c)).statut).toBe("due");
  });

  it("paiement partiel restant : partiellement payée", async () => {
    const a = await semerApporteur();
    const f = await semerFacture([20_000, 100_000]);
    await semerCommission(a, f);
    await rejeter(f);
    expect((await facture(f)).statut).toBe("partiellement_payee");
  });

  it("deux clics = un geste", async () => {
    const a = await semerApporteur();
    const f = await semerFacture([120_000]);
    await semerCommission(a, f);
    const paymentId = await paiementDe(f);
    const deux = await Promise.all(
      [1, 2].map(() =>
        rejeterEncaissement({ paymentId, motif: "Chèque revenu impayé", acteurId: ACTEUR }),
      ),
    );
    expect(deux.filter((r) => r.ok)).toHaveLength(1);
    expect(
      await prisma.activityLog.count({
        where: { action: "facture_formation.encaissement_rejete", targetId: f },
      }),
    ).toBe(1);
  });

  it("motif obligatoire ; éteint, le geste ne fait rien", async () => {
    const a = await semerApporteur();
    const f = await semerFacture([120_000]);
    await semerCommission(a, f);
    expect((await rejeter(f, "  ")).ok).toBe(false);
    delete process.env["APPORTEUR_ENCAISSEMENT_REJETE_ENABLED"];
    expect((await rejeter(f)).ok).toBe(false);
    expect((await facture(f)).statut).toBe("payee");
  });

  it("« payée » sans encaissement : rien n'est versé ; éteint, comme avant", async () => {
    const a = await semerApporteur();
    const f = await semerFacture([]);
    const c = await semerCommission(a, f);
    const r = await marquerVerse(a);
    expect(r).toMatchObject({ ok: false });
    expect((await ligne(c)).statut).toBe("due");

    delete process.env["APPORTEUR_ENCAISSEMENT_REJETE_ENABLED"];
    expect((await marquerVerse(a)).ok).toBe(true);
  });

  it("suspension levée à la main sans nouvel encaissement : toujours rien de versé", async () => {
    const a = await semerApporteur();
    const f = await semerFacture([120_000]);
    const c = await semerCommission(a, f);
    await rejeter(f);
    await prisma.commissionApporteur.update({
      where: { id: c },
      data: { litigeDepuis: null, litigeMotif: null },
    });
    expect((await marquerVerse(a)).ok).toBe(false);
  });
});
