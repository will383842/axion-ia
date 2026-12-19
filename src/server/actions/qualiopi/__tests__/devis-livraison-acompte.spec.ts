import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  factures: [] as Array<{ lignes: unknown; statut: string }>,
  factureUnique: null as unknown,
  updateDevis: vi.fn(async () => ({ count: 1 })),
  updSession: vi.fn(async (_a: unknown) => ({ count: 1 })),
  updMission: vi.fn(async (_a: unknown) => ({ count: 1 })),
}));

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/reviews/invitations-clients", () => ({ demanderAvisPourDevis: vi.fn() }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => ({ userId: "u", role: "super_admin" }),
  requireHabilitation: async () => ({ userId: "u", role: "super_admin" }),
  logQualiopiActivity: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    factureFormation: {
      findMany: async () => h.factures,
      findUnique: async () => h.factureUnique,
    },
    devis: { updateMany: h.updateDevis },
    trainingSession: { updateMany: h.updSession },
    auditMission: { updateMany: h.updMission },
    $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
  },
}));

import { demarrerLivraisonDevisAction } from "../devis-livraison";
import { propagerAcompteRecu } from "@/server/qualiopi/devis/etape-paiement-serveur";

const ID = "7b0f2c1e-3d4a-4b5c-8d9e-0a1b2c3d4e5f";
const acompte = (statut: string) => ({
  lignes: [{ designation: "Acompte de 30 % — devis X" }],
  statut,
});

beforeEach(() => vi.clearAllMocks());

describe("démarrer la livraison — garde acompte (CGV 6.5)", () => {
  it("refusé tant que l'acompte n'est pas payé", async () => {
    h.factures = [acompte("emise")];
    expect(await demarrerLivraisonDevisAction(ID)).toEqual({
      error: "En attente du virement d'acompte",
    });
    expect(h.updateDevis).not.toHaveBeenCalled();
  });
  it("refusé sans facture d'acompte", async () => {
    h.factures = [];
    expect("error" in (await demarrerLivraisonDevisAction(ID))).toBe(true);
    expect(h.updateDevis).not.toHaveBeenCalled();
  });
  it("accepté une fois l'acompte payé", async () => {
    h.factures = [acompte("payee")];
    expect(await demarrerLivraisonDevisAction(ID)).toEqual({ data: { id: ID } });
    expect(h.updateDevis).toHaveBeenCalledTimes(1);
  });
});

describe("propagerAcompteRecu", () => {
  it("pose acompteRecu sur session et mission liées au devis", async () => {
    h.factureUnique = {
      devisId: ID,
      statut: "payee",
      lignes: acompte("payee").lignes,
      paidAt: new Date(),
      montantTtcCents: 12000,
    };
    expect(await propagerAcompteRecu("f1")).toBe(true);
    const arg = h.updSession.mock.calls[0]![0] as {
      where: unknown;
      data: { acompteRecu: boolean };
    };
    expect(arg.data.acompteRecu).toBe(true);
    expect(arg.where).toEqual({ devisId: ID, acompteRecu: false });
    expect(h.updMission).toHaveBeenCalledTimes(1);
  });
  it("sans effet : solde, facture non soldée, ou sans devis", async () => {
    h.factureUnique = {
      devisId: ID,
      statut: "payee",
      lignes: [{ designation: "Solde" }],
      paidAt: null,
      montantTtcCents: 1,
    };
    expect(await propagerAcompteRecu("f")).toBe(false);
    h.factureUnique = {
      devisId: ID,
      statut: "partiellement_payee",
      lignes: acompte("x").lignes,
      paidAt: null,
      montantTtcCents: 1,
    };
    expect(await propagerAcompteRecu("f")).toBe(false);
    h.factureUnique = {
      devisId: null,
      statut: "payee",
      lignes: acompte("x").lignes,
      paidAt: null,
      montantTtcCents: 1,
    };
    expect(await propagerAcompteRecu("f")).toBe(false);
    expect(h.updSession).not.toHaveBeenCalled();
  });
});
