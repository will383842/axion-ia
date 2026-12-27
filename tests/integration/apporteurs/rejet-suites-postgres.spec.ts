/**
 * 3-G3 : les SUITES d'un encaissement rejeté (avoir, complément, prime, date de solde, levée),
 * CONTRE UN VRAI POSTGRES. Montants inventés. REFUSE de tourner contre une base non jetable.
 *
 *     pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/rejet-suites-postgres.spec.ts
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
vi.mock("@/auth", () => ({ auth: async () => null }));

const h = vi.hoisted(() => ({
  active: true,
  registre: "ok",
  alertes: [] as Array<{ code: string; jobId: string }>,
  envoyes: new Set<string>(),
  courriels: [] as string[],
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
vi.mock("@/features/apporteurs-reseau/envoi-argent", async (o) => ({
  ...(await o<Record<string, unknown>>()),
  envoyerEmailArgent: async (m: { gabarit: string }) => {
    h.courriels.push(m.gabarit);
    return "envoye";
  },
  signalerSiNonParti: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/annuaire", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  lireEntrepriseParSiren: async (siren: string) =>
    h.registre === "ok"
      ? { ok: true, entreprise: { siren, active: h.active, francaise: true, naf: "7022Z" } }
      : { ok: false, raison: h.registre },
}));

import { encryptPii } from "../../../src/lib/pii-crypto";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { prisma } from "../../../src/lib/prisma";
import {
  lireVirementsAFaire,
  marquerVerse,
  oublierCacheRegistre,
  rejeterEncaissement,
  signalerEntreprisesFermeesAvantVirement,
} from "../../../src/features/apporteurs-reseau/facturation";
import { reprendreApresAvoirsClients } from "../../../src/features/apporteurs-reseau/avoir-client";
import {
  constaterChallengesAvecEtat,
  recompterPrime,
} from "../../../src/features/apporteurs-reseau/challenge-constat";
import { lireEspaceCommissions } from "../../../src/features/apporteurs-reseau/espace-commissions";
import { leverSuspension } from "../../../src/features/apporteurs-reseau/litige";
import { lireVirementsSortants } from "../../../src/server/paiements-sortants/virements";
import { enregistrerPaiementFacture } from "../../../src/server/qualiopi/financements/facture-libre";

const PREFIXE = "Rejet-suites-";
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
  await prisma.presentationEntreprise.deleteMany({ where: { apporteurId: { in: apporteurs } } });
  await prisma.payment.deleteMany({ where: { factureFormationId: { in: factures } } });
  await prisma.factureFormation.deleteMany({ where: { id: { in: factures } } });
  await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
  apporteurs.length = 0;
  factures.length = 0;
}

beforeEach(() => {
  h.active = true;
  h.registre = "ok";
  h.alertes.length = 0;
  h.envoyes.clear();
  h.courriels.length = 0;
  oublierCacheRegistre();
  process.env["APPORTEUR_ENCAISSEMENT_REJETE_ENABLED"] = "true";
});
afterEach(async () => {
  delete process.env["APPORTEUR_ENCAISSEMENT_REJETE_ENABLED"];
  await nettoyer();
});
afterAll(async () => prisma.$disconnect());

const rej = async (f: string, p?: string) =>
  rejeterEncaissement({
    paymentId: p ?? (await paiementDe(f)),
    motif: "Chèque revenu impayé",
    acteurId: ACTEUR,
  });
const avoir = async (f: string, ht: number, ttc: number) => {
  const a = await prisma.factureFormation.create({
    data: {
      numero: `${PREFIXE}AV${randomUUID().slice(0, 10)}`,
      destinataire: "entreprise",
      destinataireNom: "x",
      montantHtCents: -ht,
      montantTtcCents: -ttc,
      statut: "emise",
      emiseAt: new Date(),
      avoirDeId: f,
    },
    select: { id: true },
  });
  factures.unshift(a.id);
  return a.id;
};
const encaisser = (f: string, montantCents: number, paidAt = new Date()) =>
  enregistrerPaiementFacture({
    factureId: f,
    montantCents,
    paidAt,
    mode: "manual_wire",
    recordedByAdminId: ADMIN,
  });
let ADMIN = "";
async function devisJ(journees: number) {
  const c = await prisma.client.create({
    data: { numero: `CS-${randomUUID().slice(0, 12)}`, raisonSociale: "Client essai" },
    select: { id: true },
  });
  const d = await prisma.devis.create({
    data: {
      numero: `DS-${randomUUID().slice(0, 12)}`,
      clientId: c.id,
      lignes: [
        {
          designation: "Journée IA",
          quantite: journees,
          prixUnitaireHtCents: 100_000,
          offreCode: "journee-ia",
        },
      ],
      montantTotalHtCents: 100_000 * journees,
      mentionTva: "x",
      dateValidite: new Date(),
      journeeIa: true,
      statut: "accepte",
      acceptedAt: new Date("2026-11-02"),
    },
    select: { id: true },
  });
  return d.id;
}
const dater = (
  f: string,
  devisId: string | null,
  emise: string,
  paid: string,
  ht?: number,
  ttc?: number,
) =>
  prisma.factureFormation.update({
    where: { id: f },
    data: {
      devisId,
      emiseAt: new Date(emise),
      paidAt: new Date(paid),
      ...(ht ? { montantHtCents: ht, montantTtcCents: ttc! } : {}),
    },
  });

const CH = {
  debutLe: new Date("2026-11-01"),
  finLe: new Date("2026-11-30"),
  paiementJusquAu: new Date("2026-12-20"),
  seuil: 2,
  reglement: "Essai",
  suspenduLe: null,
  produit: "journee-ia",
  produitsEligibles: ["journee-ia"],
};

describe("suites d'un encaissement rejeté", () => {
  beforeEach(async () => {
    ADMIN =
      (await prisma.adminUser.findFirst({ select: { id: true } }))?.id ??
      (
        await prisma.adminUser.create({
          data: { email: "s@example.test", passwordHash: "x", name: "s" } as never,
        })
      ).id;
  });

  it("rejet puis avoir total : la commission est annulée, jamais versée", async () => {
    const a = await semerApporteur();
    const f = await semerFacture([120_000]);
    const c = await semerCommission(a, f, false);
    await rej(f);
    await avoir(f, 100_000, 120_000);
    await reprendreApresAvoirsClients();
    expect((await ligne(c)).statut).toBe("annulee");
  });

  it("déjà versée, rejet, avoir total : reprise automatique, une seule", async () => {
    const a = await semerApporteur();
    const f = await semerFacture([120_000]);
    const c = await semerCommission(a, f);
    await marquerVerse(a);
    await rej(f);
    await avoir(f, 100_000, 120_000);
    await reprendreApresAvoirsClients();
    await reprendreApresAvoirsClients();
    const r = await prisma.commissionApporteur.findMany({ where: { palier: `reprise-de:${c}` } });
    expect(r.map((x) => x.montantCents)).toEqual([-10_000]);
  });

  it("aucun euro encaissé : rien n'est versé, même facture annulée par avoir", async () => {
    const a = await semerApporteur();
    const f = await semerFacture([120_000]);
    const c = await semerCommission(a, f);
    await rej(f);
    await avoir(f, 100_000, 120_000);
    await prisma.commissionApporteur.update({
      where: { id: c },
      data: { litigeDepuis: null, litigeMotif: null },
    });
    expect((await marquerVerse(a)).ok).toBe(false);
  });

  it("le complément d'une commission versée est suspendu avec elle", async () => {
    const a = await semerApporteur();
    const f = await semerFacture([120_000]);
    const c = await semerCommission(a, f);
    await prisma.commissionApporteur.update({
      where: { id: c },
      data: { statut: "versee", verseeAt: new Date() },
    });
    const k = await semerCommission(a, randomUUID());
    await prisma.commissionApporteur.update({
      where: { id: k },
      data: { palier: `complement-de:${c}`, montantCents: 4_000 },
    });
    await rej(f);
    expect((await ligne(k)).litigeDepuis).not.toBeNull();
    expect((await leverSuspension(k)).ok).toBe(false);
    await prisma.commissionApporteur.update({
      where: { id: k },
      data: { litigeDepuis: null, litigeMotif: null },
    });
    expect((await marquerVerse(a)).ok).toBe(false);
    await prisma.commissionApporteur.update({
      where: { id: k },
      data: { litigeDepuis: new Date(), litigeMotif: "[encaissement rejeté] essai" },
    });
    await encaisser(f, 120_000);
    expect((await leverSuspension(k)).ok).toBe(true);
    expect(await marquerVerse(a)).toMatchObject({ ok: true, totalCents: 4_000 });
  });

  it("facture rejetée, annulée par avoir, refaite et payée : la levée est possible", async () => {
    const d = await devisJ(1);
    const a = await semerApporteur();
    const f1 = await semerFacture([120_000]);
    await dater(f1, d, "2026-11-03", "2026-11-05");
    const c = await semerCommission(a, f1);
    await rej(f1);
    const f2 = await semerFacture([]);
    await prisma.factureFormation.update({
      where: { id: f2 },
      data: { devisId: d, statut: "emise", paidAt: null },
    });
    await avoir(f1, 100_000, 120_000);
    await reprendreApresAvoirsClients();
    expect((await ligne(c)).statut).toBe("due");
    expect((await leverSuspension(c)).ok).toBe(false);
    await encaisser(f2, 120_000);
    expect((await leverSuspension(c)).ok).toBe(true);
    expect(await marquerVerse(a)).toMatchObject({ ok: true, totalCents: 10_000 });
  });

  it("acompte remboursé par avoir, solde rejeté : la commission attend, puis est versée", async () => {
    const d = await devisJ(1);
    const a = await semerApporteur();
    const f1 = await semerFacture([48_000]);
    await dater(f1, d, "2026-11-03", "2026-11-05", 40_000, 48_000);
    const f2 = await semerFacture([72_000]);
    await dater(f2, d, "2026-11-10", "2026-11-20", 60_000, 72_000);
    const c = await semerCommission(a, f2, false);
    await rej(f2);
    await avoir(f1, 40_000, 48_000);
    await reprendreApresAvoirsClients();
    expect(await ligne(c)).toMatchObject({ statut: "due", montantCents: 10_000 });
    expect((await ligne(c)).litigeDepuis).not.toBeNull();
    await encaisser(f2, 72_000);
    expect((await leverSuspension(c)).ok).toBe(true);
  });

  it("acompte payé, solde rejeté : la Journée ne compte plus", async () => {
    const d = await devisJ(2);
    const a = await semerApporteur();
    const f1 = await semerFacture([72_000]);
    await dater(f1, d, "2026-11-03", "2026-11-05", 60_000, 72_000);
    const f2 = await semerFacture([168_000]);
    await dater(f2, d, "2026-11-10", "2026-11-20", 140_000, 168_000);
    await semerCommission(a, f2, false);
    expect((await recompterPrime(CH, a)).nbJournees).toBe(2);
    await rej(f2);
    expect((await recompterPrime(CH, a)).nbJournees).toBe(0);
  });

  it("une prime qui compte cette facture est suspendue tout de suite", async () => {
    const d = await devisJ(2);
    const a = await semerApporteur();
    const f = await semerFacture([240_000]);
    await dater(f, d, "2026-11-10", "2026-11-20", 200_000, 240_000);
    await semerCommission(a, f, false);
    const ch = await prisma.challengeApporteur.create({
      data: {
        ...CH,
        titre: "Essai",
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        primeHtCents: 5_000,
        reglementSha256: "a".repeat(64),
        statut: "publie",
        publieAt: new Date("2026-11-01"),
      },
    });
    const prime = randomUUID();
    const pc = await semerCommission(a, prime);
    await prisma.commissionApporteur.update({
      where: { id: pc },
      data: { activite: "prime_challenge", palier: `challenge:${ch.id}`, montantCents: 5_000 },
    });
    await prisma.challengePrime.create({
      data: {
        id: prime,
        challengeId: ch.id,
        apporteurId: a,
        statut: "validee",
        atteintLe: new Date("2026-11-10"),
        nbJournees: 2,
        preuves: [{ factureId: f, factureCleId: f }],
        commissionId: pc,
      },
    });
    try {
      await rej(f);
      expect((await ligne(pc)).litigeDepuis).not.toBeNull();
      expect((await marquerVerse(a)).ok).toBe(false);
      await constaterChallengesAvecEtat(new Date("2026-12-26"));
      expect((await leverSuspension(pc)).ok).toBe(false);
    } finally {
      await prisma.challengeApporteur.update({
        where: { id: ch.id },
        data: { statut: "archive", archiveAt: new Date() },
      });
    }
  });

  it("facture payée deux fois, la première rejetée : la date de solde suit", async () => {
    const a = await semerApporteur();
    const f = await semerFacture([]);
    await semerCommission(a, f);
    await prisma.factureFormation.update({
      where: { id: f },
      data: { statut: "emise", paidAt: null },
    });
    await encaisser(f, 120_000, new Date("2026-11-10"));
    await encaisser(f, 120_000, new Date("2026-12-22"));
    const p = await prisma.payment.findFirstOrThrow({
      where: { factureFormationId: f },
      orderBy: { paidAt: "asc" },
    });
    expect(await rej(f, p.id)).toMatchObject({ ok: true, factureRouverte: false });
    expect((await facture(f)).paidAt).toEqual(new Date("2026-12-22"));
  });

  it("levée refusée sans nouvel encaissement, acceptée après, puis versée", async () => {
    const a = await semerApporteur();
    const f = await semerFacture([120_000]);
    const c = await semerCommission(a, f);
    await rej(f);
    expect((await leverSuspension(c)).ok).toBe(false);
    await encaisser(f, 120_000);
    expect((await leverSuspension(c)).ok).toBe(true);
    // L'e-mail de levée parle d'une contestation close : jamais après un rejet.
    expect(h.courriels).not.toContain("apporteur-commission-suspension");
    expect(await marquerVerse(a)).toMatchObject({ ok: true, totalCents: 10_000 });
  });

  it("contestation en cours, puis rejet : la levée attend quand même le paiement", async () => {
    const a = await semerApporteur();
    const f = await semerFacture([120_000]);
    const c = await semerCommission(a, f, false);
    await prisma.commissionApporteur.update({
      where: { id: c },
      data: { litigeDepuis: new Date(), litigeMotif: "contestation écrite" },
    });
    await rej(f);
    expect((await leverSuspension(c)).ok).toBe(false);
    await encaisser(f, 120_000);
    expect((await leverSuspension(c)).ok).toBe(true);
    expect(h.courriels).toContain("apporteur-commission-suspension");
  });

  it("prime : jamais libérée ni dite contestée avant le nouveau paiement", async () => {
    const d = await devisJ(2);
    const a = await semerApporteur();
    const f = await semerFacture([240_000]);
    await dater(f, d, "2026-11-10", "2026-11-20", 200_000, 240_000);
    await semerCommission(a, f, false);
    const ch = await prisma.challengeApporteur.create({
      data: {
        ...CH,
        titre: "Essai",
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        primeHtCents: 5_000,
        reglementSha256: "a".repeat(64),
        statut: "publie",
        publieAt: new Date("2026-11-01"),
      },
    });
    const prime = randomUUID();
    const pc = await semerCommission(a, prime);
    await prisma.commissionApporteur.update({
      where: { id: pc },
      data: { activite: "prime_challenge", palier: `challenge:${ch.id}`, montantCents: 5_000 },
    });
    await prisma.challengePrime.create({
      data: {
        id: prime,
        challengeId: ch.id,
        apporteurId: a,
        statut: "validee",
        atteintLe: new Date("2026-11-10"),
        nbJournees: 2,
        preuves: [{ factureId: f, factureCleId: f }],
        commissionId: pc,
      },
    });
    try {
      await rej(f);
      const vue = await lireEspaceCommissions({ id: a, regimeTva: "franchise_293b" });
      expect(vue.horsEntreprise.map((x) => x.etat)).toEqual(["suspendue_paiement"]);
      // Avant tout constat, client toujours impayé : refusé.
      expect((await leverSuspension(pc)).ok).toBe(false);
      // Et « Virement fait » aussi : rien n'est versé.
      expect((await marquerVerse(a)).ok).toBe(false);
      expect((await ligne(pc)).verseeAt).toBeNull();
      await encaisser(f, 240_000, new Date("2026-12-10"));
      expect((await leverSuspension(pc)).ok).toBe(true);
      expect(await marquerVerse(a)).toMatchObject({ ok: true, totalCents: 5_000 });
    } finally {
      await prisma.challengeApporteur.update({
        where: { id: ch.id },
        data: { statut: "archive", archiveAt: new Date() },
      });
    }
  });

  it("prime déjà contestée, puis rejet : la levée attend quand même le paiement", async () => {
    const d = await devisJ(2);
    const a = await semerApporteur();
    const f = await semerFacture([240_000]);
    await dater(f, d, "2026-11-10", "2026-11-20", 200_000, 240_000);
    await semerCommission(a, f, false);
    const ch = await prisma.challengeApporteur.create({
      data: {
        ...CH,
        titre: "Essai",
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        primeHtCents: 5_000,
        reglementSha256: "a".repeat(64),
        statut: "publie",
        publieAt: new Date("2026-11-01"),
      },
    });
    const prime = randomUUID();
    const pc = await semerCommission(a, prime);
    await prisma.commissionApporteur.update({
      where: { id: pc },
      data: {
        activite: "prime_challenge",
        palier: `challenge:${ch.id}`,
        montantCents: 5_000,
        litigeDepuis: new Date(),
        litigeMotif: "contestation écrite",
      },
    });
    await prisma.challengePrime.create({
      data: {
        id: prime,
        challengeId: ch.id,
        apporteurId: a,
        statut: "validee",
        atteintLe: new Date("2026-11-10"),
        nbJournees: 2,
        preuves: [{ factureId: f, factureCleId: f }],
        commissionId: pc,
      },
    });
    try {
      await rej(f);
      expect(await leverSuspension(pc)).toEqual({
        ok: false,
        message:
          "Le compte du challenge n'est plus atteint : enregistrez le nouvel encaissement, ou attendez le prochain constat pour décider de la prime.",
      });
      expect((await marquerVerse(a)).ok).toBe(false);
      expect((await ligne(pc)).verseeAt).toBeNull();
      await encaisser(f, 240_000, new Date("2026-12-10"));
      expect((await leverSuspension(pc)).ok).toBe(true);
      expect(await marquerVerse(a)).toMatchObject({ ok: true, totalCents: 5_000 });
    } finally {
      await prisma.challengeApporteur.update({
        where: { id: ch.id },
        data: { statut: "archive", archiveAt: new Date() },
      });
    }
  });

  it("prime gardée par le dirigeant : elle se libère même sous le seuil", async () => {
    const a = await semerApporteur();
    const ch = await prisma.challengeApporteur.create({
      data: {
        ...CH,
        titre: "Essai",
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        primeHtCents: 5_000,
        reglementSha256: "a".repeat(64),
        statut: "archive",
        archiveAt: new Date(),
      },
    });
    const prime = randomUUID();
    const pc = await semerCommission(a, prime);
    await prisma.commissionApporteur.update({
      where: { id: pc },
      data: {
        activite: "prime_challenge",
        palier: `challenge:${ch.id}`,
        litigeDepuis: new Date(),
        litigeMotif: "[encaissement rejeté] essai",
      },
    });
    const semee = await prisma.challengePrime.create({
      data: {
        id: prime,
        challengeId: ch.id,
        apporteurId: a,
        statut: "validee",
        atteintLe: new Date("2026-11-10"),
        nbJournees: 2,
        preuves: [],
        commissionId: pc,
      },
    });
    expect((await leverSuspension(pc)).ok).toBe(false);
    await prisma.challengePrime.update({
      where: { id: semee.id },
      data: { motif: "[reprise abandonnée] geste du dirigeant" },
    });
    expect((await leverSuspension(pc)).ok).toBe(true);
  });

  it("entreprise fermée : une ligne suspendue n'attend pas de virement, aucune alerte", async () => {
    h.active = false;
    const a = await semerApporteur();
    const f = await semerFacture([120_000]);
    await semerCommission(a, f);
    await rej(f);
    expect(await signalerEntreprisesFermeesAvantVirement()).toBe(0);
  });

  it("facture « payée » sans encaissement : la liste à virer dit de ne pas virer", async () => {
    const a = await semerApporteur();
    const f = await semerFacture([]);
    await semerCommission(a, f);
    const v = (await lireVirementsAFaire()).find((x) => x.apporteurId === a);
    expect(v?.facturesNonCouvertes).toEqual([(await facture(f)).numero]);
    const sortants = async () =>
      (await lireVirementsSortants(new Date(), () => null)).filter((x) => x.beneficiaireId === a);
    expect(await sortants()).toEqual([]);
    delete process.env["APPORTEUR_ENCAISSEMENT_REJETE_ENABLED"];
    const eteint = (await lireVirementsAFaire()).find((x) => x.apporteurId === a);
    expect(eteint).toBeDefined();
    expect(eteint).not.toHaveProperty("facturesNonCouvertes");
    expect(await sortants()).toHaveLength(1);
  });

  it("virement refusé après un rejet : le message parle du paiement, pas d'une contestation", async () => {
    const a = await semerApporteur();
    const f = await semerFacture([120_000]);
    await semerCommission(a, f);
    await rej(f);
    const r = await marquerVerse(a);
    expect(r).toMatchObject({ ok: false });
    expect((r as { message: string }).message).toContain("paiement du client rejeté");
  });

  it("entreprise fermée : deux autofactures en attente, une seule alerte", async () => {
    h.active = false;
    const a = await semerApporteur();
    const premiere = await semerCommission(a, await semerFacture([120_000]));
    await semerCommission(a, await semerFacture([120_000]));
    expect(await signalerEntreprisesFermeesAvantVirement()).toBe(1);
    await prisma.commissionApporteur.update({
      where: { id: premiere },
      data: { statut: "versee", verseeAt: new Date() },
    });
    expect(await signalerEntreprisesFermeesAvantVirement()).toBe(0);
  });

  it("espace de l'apporteur : « paiement non abouti » pour lui seul, sans le motif", async () => {
    const a = await semerApporteur();
    const b = await semerApporteur();
    for (const x of [a, b]) {
      const f = await semerFacture([120_000]);
      const p = await prisma.presentationEntreprise.create({
        data: {
          apporteurId: x,
          siren: "987654324",
          denomination: `${PREFIXE}client`,
          personneNom: encryptPii("Test")!,
          personneEmail: encryptPii("c@example.test")!,
          recueAt: new Date(),
        },
        select: { id: true },
      });
      const c = await semerCommission(x, f);
      await prisma.commissionApporteur.update({ where: { id: c }, data: { presentationId: p.id } });
      if (x === a) await rej(f);
      else
        await prisma.commissionApporteur.update({
          where: { id: c },
          data: { litigeDepuis: new Date(), litigeMotif: "contestation écrite" },
        });
    }
    const etats = async (id: string) => {
      const v = await lireEspaceCommissions({ id, regimeTva: "franchise_293b" });
      expect(JSON.stringify(v)).not.toContain("Chèque revenu impayé");
      return v.entreprises.flatMap((e) => e.commissions.map((c) => c.etat));
    };
    expect(await etats(a)).toEqual(["suspendue_paiement"]);
    expect(await etats(b)).toEqual(["suspendue"]);
  });

  it("registre « introuvable » mais immatriculation validée sur pièce : pas d'alerte", async () => {
    h.registre = "introuvable";
    const a = await semerApporteur();
    await semerCommission(a, await semerFacture([120_000]));
    await prisma.pieceApporteur.create({
      data: {
        apporteurId: a,
        type: "immatriculation",
        statut: "conforme",
        verifieeAt: new Date(),
        nomFichier: "essai.pdf",
        typeMime: "application/pdf",
        taille: 1,
        sha256: "a".repeat(64),
      },
    });
    expect(await signalerEntreprisesFermeesAvantVirement()).toBe(0);
    await prisma.pieceApporteur.deleteMany({ where: { apporteurId: a } });
    expect(await signalerEntreprisesFermeesAvantVirement()).toBe(1);
  });
});
