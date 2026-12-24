/**
 * Une facture entièrement annulée par avoir n'attend plus rien : aucun
 * encaissement ne doit y être enregistré. Sans avoir, rien ne change.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  statut: "emise",
  ttc: 120000 as number | null,
  ht: 100000,
  avoirs: [] as { montantTtcCents: number; statut: string }[],
  encaisse: 1000,
  create: vi.fn(async (_args: unknown) => ({ id: "p-1" })),
  update: vi.fn(async (_args: unknown) => ({})),
}));

vi.mock("@/lib/prisma", () => {
  const tx = {
    $queryRaw: vi.fn(async () => []),
    factureFormation: {
      findUniqueOrThrow: vi.fn(async () => ({
        id: "f-1",
        statut: m.statut,
        montantTtcCents: m.ttc,
        montantHtCents: m.ht,
        dossierFinancementId: null,
        avoirDeId: null,
      })),
      // Applique le filtre `statut: { not }` de la requête, pour que le cas « avoir annulé » morde.
      aggregate: vi.fn(async (args: { where: { statut: { not: string } } }) => {
        const vivants = m.avoirs.filter((a) => a.statut !== args.where.statut.not);
        return {
          _sum: {
            montantTtcCents:
              vivants.length === 0 ? null : vivants.reduce((s, a) => s + a.montantTtcCents, 0),
          },
        };
      }),
      update: (args: unknown) => m.update(args),
    },
    payment: {
      create: (args: unknown) => m.create(args),
      findMany: vi.fn(async () => [
        { amountCents: m.encaisse, paidAt: new Date("2026-10-20T10:00:00Z") },
      ]),
    },
  };
  return {
    prisma: { $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)) },
  };
});

vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(),
  requireHabilitation: vi.fn(),
  logQualiopiActivity: vi.fn(),
}));

vi.mock("@/server/partners-sync/producteurs/facturation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/partners-sync/producteurs/facturation")>()),
  emettreFaitPaiement: vi.fn(async () => null),
}));

vi.mock("./transmission-remboursement-opco", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./transmission-remboursement-opco")>()),
  preparerTransmissionRemboursementOpco: vi.fn(async () => ({ statut: "preparee" })),
}));

import { enregistrerPaiementFacture } from "./facture-libre";

const REFUS =
  "Cette facture est entièrement annulée par un avoir : aucun encaissement ne peut y être enregistré. Saisissez-le sur la facture qui la remplace.";

const encaisser = (montantCents = 1000) => {
  m.encaisse = montantCents;
  return enregistrerPaiementFacture({
    factureId: "f-1",
    montantCents,
    paidAt: new Date("2026-10-20T10:00:00Z"),
    mode: "manual_wire",
    recordedByAdminId: "admin",
  });
};

const avoir = (montantTtcCents: number, statut = "emise") => ({ montantTtcCents, statut });

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(m, { statut: "emise", ttc: 120000, ht: 100000, avoirs: [] });
});

describe("encaissement sur une facture éteinte par avoir", () => {
  it.each([
    ["un avoir total", [avoir(-120000)], 120000, "emise"],
    ["des avoirs partiels cumulant le total", [avoir(-70000), avoir(-50000)], 120000, "emise"],
    ["des avoirs dépassant le total", [avoir(-130000)], 120000, "emise"],
    ["un avoir total, TTC absent (repli HT)", [avoir(-100000)], null, "emise"],
    ["un avoir total sur une facture déjà payée", [avoir(-120000)], 120000, "payee"],
  ])("🔴 %s : refus, aucun paiement créé", async (_cas, avoirs, ttc, statut) => {
    Object.assign(m, { avoirs, ttc, statut });
    await expect(encaisser()).rejects.toThrow(REFUS);
    expect(m.create).not.toHaveBeenCalled();
    expect(m.update).not.toHaveBeenCalled();
  });

  it("avoir partiel : accepté", async () => {
    m.avoirs = [avoir(-20000)];
    const r = await encaisser(1000);
    expect(r).toMatchObject({ statut: "partiellement_payee", resteACents: 99000 });
    expect(m.create).toHaveBeenCalledTimes(1);
  });

  it("avoir total annulé : accepté", async () => {
    m.avoirs = [avoir(-120000, "annulee")];
    const r = await encaisser(1000);
    expect(r).toMatchObject({ statut: "partiellement_payee", resteACents: 119000 });
    expect(m.create).toHaveBeenCalledTimes(1);
  });

  it("sans avoir : inchangé, y compris trop-perçu et facture déjà payée", async () => {
    await expect(encaisser(130000)).resolves.toMatchObject({ statut: "payee", resteACents: 0 });
    m.statut = "payee";
    await expect(encaisser(1000)).resolves.toMatchObject({ statut: "payee", resteACents: 0 });
    expect(m.create).toHaveBeenCalledTimes(2);
  });

  it("sans avoir, facture à montant nul : pas de refus ajouté", async () => {
    Object.assign(m, { ttc: 0, ht: 0 });
    await expect(encaisser(1000)).resolves.toMatchObject({ statut: "payee" });
    expect(m.create).toHaveBeenCalledTimes(1);
  });
});
