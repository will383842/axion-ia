/** Acompte et trop-perçu : ce que le serveur exige lui-même. */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { etat } = vi.hoisted(() => ({ etat: { role: "admin" as string } }));
const mockEnregistrerPaiement = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    activityLog: { create: vi.fn() },
    factureFormation: { findUnique: vi.fn(), findMany: vi.fn(async () => []), create: vi.fn() },
    relanceProposee: { findUnique: vi.fn(), updateMany: vi.fn() },
    planRecurrent: { create: vi.fn(), updateMany: vi.fn() },
    payment: { findMany: vi.fn(async () => []) },
    devis: { findUnique: vi.fn() },
    documentSignature: { findMany: vi.fn(async () => []) },
  },
}));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: vi.fn(() => null) }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn(async () => ({ enqueued: true })) }));

vi.mock("@/server/actions/knowledge/_guards", async () => {
  const { peutEcrire } = await import("@/server/auth/habilitations");
  const requireAdminRead = async () => ({ userId: "u-1", role: etat.role });
  return {
    requireAdminRead,
    requireAdminWrite: async () => {
      const session = await requireAdminRead();
      if (!peutEcrire(session.role)) throw new Error("forbidden: écriture refusée");
      return session;
    },
    requireAdminPublish: vi.fn(),
    requireAdminDelete: vi.fn(),
    requireSuperAdmin: vi.fn(),
  };
});

vi.mock("@/server/qualiopi/financements/facture-libre", () => ({
  genererFactureLibre: vi.fn(),
  totauxFactureAEmettre: vi.fn(),
  TropPercuNonConfirme: class extends Error {
    tropPercu = { montantCents: 99_999_00, resteDuCents: 72_000, encaisseCents: 0 };
  },
  genererAvoirFacture: vi.fn(),
  enregistrerPaiementFacture: (...a: unknown[]) => mockEnregistrerPaiement(...a),
}));
vi.mock("@/server/qualiopi/financements/dossier-financement", () => ({
  transitionnerDossier: vi.fn(),
  creerDossierDepuisSession: vi.fn(),
}));

import {
  apercuFactureDepuisDevisAction,
  enregistrerPaiementFactureAction,
  genererFactureDepuisDevisAction,
} from "./facturation-hub";
import { TropPercuNonConfirme } from "@/server/qualiopi/financements/facture-libre";
import { prisma } from "@/lib/prisma";

const ID = "33333333-3333-4333-8333-333333333333";
const paiement = {
  factureId: ID,
  montantCents: 120_000,
  paidAt: new Date("2026-06-01T10:00:00.000Z"),
  mode: "manual_wire" as const,
};

beforeEach(() => {
  vi.clearAllMocks();
  mockEnregistrerPaiement.mockResolvedValue({ paymentId: "p", statut: "payee", resteACents: 0 });
});

describe("acompte absent ou faux : le serveur refuse, rien n'est lu ni émis", () => {
  it.each([undefined, null, 0, -1, 91, 150, Number.NaN, "", 30.5])("acompte %s", async (v) => {
    for (const action of [genererFactureDepuisDevisAction, apercuFactureDepuisDevisAction]) {
      const res = await action({ devisId: ID, nature: "acompte", acomptePercent: v });
      expect(res).toEqual({ error: expect.stringContaining("entre 1 et 90 %") });
    }
    expect(prisma.devis.findUnique).not.toHaveBeenCalled();
  });
});

describe("trop-perçu : la garde est toujours demandée au service", () => {
  it("sans confirmation, puis avec le reste dû confirmé", async () => {
    await enregistrerPaiementFactureAction(paiement);
    expect(mockEnregistrerPaiement.mock.calls[0]?.[0]).toMatchObject({ gardeTropPercu: {} });
    await enregistrerPaiementFactureAction({
      ...paiement,
      tropPercuConfirmeResteCents: 72_000,
      tropPercuConfirmeEncaisseCents: 48_000,
    });
    expect(mockEnregistrerPaiement.mock.calls[1]?.[0]).toMatchObject({
      gardeTropPercu: { confirme: { resteCents: 72_000, encaisseCents: 48_000 } },
    });
  });

  it("le refus rend les montants à confirmer", async () => {
    const Refus = TropPercuNonConfirme as unknown as new () => Error;
    mockEnregistrerPaiement.mockRejectedValue(new Refus());
    const res = await enregistrerPaiementFactureAction(paiement);
    expect(res).toMatchObject({ tropPercu: { resteDuCents: 72_000 } });
  });
});

describe("émission : la confirmation est exigée par le serveur", () => {
  const confirmee = {
    devisId: ID,
    nature: "solde",
    montantHtConfirmeCents: 100_000,
    montantTtcConfirmeCents: 120_000,
    dejaFactureConfirmeCents: 0,
  };
  it.each<[string, Record<string, unknown>]>([
    ["devis seul", { devisId: ID }],
    ["ancien écran : acompte sans montant", { devisId: ID, acomptePercent: 30 }],
    ["sans nature", { ...confirmee, nature: undefined }],
    ["sans HT", { ...confirmee, montantHtConfirmeCents: undefined }],
    ["sans TTC", { ...confirmee, montantTtcConfirmeCents: undefined }],
    ["sans le déjà facturé", { ...confirmee, dejaFactureConfirmeCents: undefined }],
  ])("%s → « Rechargez la page », rien n'est lu ni émis", async (_nom, entree) => {
    expect(await genererFactureDepuisDevisAction(entree)).toEqual({
      error: expect.stringContaining("Rechargez la page"),
    });
    expect(prisma.devis.findUnique).not.toHaveBeenCalled();
  });
});

describe("trop-perçu confirmé : noté au journal d'activité", () => {
  const changes = () =>
    vi.mocked(prisma.activityLog.create).mock.calls[0]?.[0].data.changes as Record<string, unknown>;

  it("note la confirmation et le reste dû affiché, sans rien d'autre sur le client", async () => {
    mockEnregistrerPaiement.mockResolvedValue({
      paymentId: "p",
      statut: "payee",
      resteACents: 0,
      tropPercuAccepte: { resteDuCents: 72_000 },
    });
    const res = await enregistrerPaiementFactureAction({
      ...paiement,
      tropPercuConfirmeResteCents: 72_000,
      tropPercuConfirmeEncaisseCents: 0,
    });
    expect(res).toEqual({ data: { paymentId: "p", statut: "payee", resteACents: 0 } });
    expect(changes()).toEqual({
      montantCents: 120_000,
      mode: "manual_wire",
      statut: "payee",
      resteACents: 0,
      tropPercuConfirme: true,
      resteDuAfficheCents: 72_000,
    });
  });

  it("encaissement ordinaire : rien de plus au journal", async () => {
    await enregistrerPaiementFactureAction(paiement);
    expect(changes()).not.toHaveProperty("tropPercuConfirme");
  });
});
