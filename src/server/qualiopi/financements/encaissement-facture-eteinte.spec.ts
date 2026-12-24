/**
 * Une facture entièrement annulée par avoir n'attend plus rien : aucun
 * encaissement ne doit y être enregistré. Sans avoir, rien ne change.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  statut: "emise",
  ttc: 120000 as number | null,
  ht: 100000,
  tva: 20000,
  avoirs: [] as {
    avoirDeId: string;
    montantHtCents: number;
    montantTvaCents: number;
    montantTtcCents: number;
    statut: string;
  }[],
  encaisse: 1000,
  create: vi.fn(async (_args: unknown) => ({ id: "p-1" })),
  update: vi.fn(async (_args: unknown) => ({})),
  ordre: [] as string[],
}));

vi.mock("@/lib/prisma", () => {
  const tx = {
    $queryRaw: vi.fn(async () => {
      m.ordre.push("verrou");
      return [];
    }),
    factureFormation: {
      findUniqueOrThrow: vi.fn(async () => ({
        id: "f-1",
        statut: m.statut,
        montantTtcCents: m.ttc,
        montantHtCents: m.ht,
        montantTvaCents: m.tva,
        dossierFinancementId: null,
        avoirDeId: null,
      })),
      // Applique le filtre réel de la requête (facture visée, statut), pour qu'il morde.
      findMany: vi.fn(async (args: { where: { avoirDeId: string; statut: { not: string } } }) => {
        m.ordre.push("avoirs");
        return m.avoirs.filter(
          (a) => a.avoirDeId === args.where.avoirDeId && a.statut !== args.where.statut.not,
        );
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
  "Cette facture est entièrement annulée par un avoir : aucun encaissement ne peut y être enregistré. S'il existe une facture de remplacement, saisissez-le sur celle-ci ; sinon, le remboursement au client est à traiter à part.";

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

/** Avoir : montants négatifs ; par défaut TVA à 20 % du HT. */
const avoir = (
  montantHtCents: number,
  montantTtcCents = Math.round(montantHtCents * 1.2),
  statut = "emise",
  avoirDeId = "f-1",
) => ({
  avoirDeId,
  montantHtCents,
  montantTvaCents: montantTtcCents - montantHtCents,
  montantTtcCents,
  statut,
});

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(m, { statut: "emise", ttc: 120000, ht: 100000, tva: 20000, avoirs: [], ordre: [] });
});

describe("encaissement sur une facture éteinte par avoir", () => {
  it.each([
    ["un avoir total", [avoir(-100000)], 120000, "emise"],
    ["des avoirs partiels cumulant le total", [avoir(-60000), avoir(-40000)], 120000, "emise"],
    ["des avoirs dépassant le total", [avoir(-110000)], 120000, "emise"],
    ["un avoir total, TTC absent (repli HT + TVA)", [avoir(-100000)], null, "emise"],
    ["un avoir total sur une facture déjà payée", [avoir(-100000)], 120000, "payee"],
    ["TTC net nul, HT net encore positif", [avoir(-90000, -120000)], 120000, "emise"],
  ])("🔴 %s : refus, aucun paiement créé", async (_cas, avoirs, ttc, statut) => {
    Object.assign(m, { avoirs, ttc, statut });
    await expect(encaisser()).rejects.toThrow(REFUS);
    expect(m.create).not.toHaveBeenCalled();
    expect(m.update).not.toHaveBeenCalled();
  });

  it("🔴 tout le HT annulé, 1 centime de TTC resté par l'arrondi de la TVA : refus", async () => {
    // TVA arrondie pièce par pièce : 12004 - 6001 - 6002 = 1, alors que 10003 - 5001 - 5002 = 0.
    Object.assign(m, {
      ht: 10003,
      tva: 2001,
      ttc: 12004,
      avoirs: [avoir(-5001, -6001), avoir(-5002, -6002)],
    });
    await expect(encaisser(1)).rejects.toThrow(REFUS);
    expect(m.create).not.toHaveBeenCalled();
    expect(m.update).not.toHaveBeenCalled();
  });

  it("avoirs lus une seule fois, APRÈS le verrou de la facture", async () => {
    await encaisser(1000);
    expect(m.ordre).toEqual(["verrou", "avoirs"]);
  });

  it("avoir partiel : accepté", async () => {
    m.avoirs = [avoir(-20000, -20000)];
    const r = await encaisser(1000);
    expect(r).toMatchObject({ statut: "partiellement_payee", resteACents: 99000 });
    expect(m.create).toHaveBeenCalledTimes(1);
  });

  it("avoir total annulé : accepté", async () => {
    m.avoirs = [avoir(-100000, -120000, "annulee")];
    const r = await encaisser(1000);
    expect(r).toMatchObject({ statut: "partiellement_payee", resteACents: 119000 });
    expect(m.create).toHaveBeenCalledTimes(1);
  });

  it("avoir d'une autre facture : ignoré", async () => {
    m.avoirs = [avoir(-100000, -120000, "emise", "f-2")];
    await expect(encaisser(1000)).resolves.toMatchObject({ resteACents: 119000 });
  });

  it("sans avoir : inchangé, y compris trop-perçu et facture déjà payée", async () => {
    await expect(encaisser(130000)).resolves.toMatchObject({ statut: "payee", resteACents: 0 });
    m.statut = "payee";
    await expect(encaisser(1000)).resolves.toMatchObject({ statut: "payee", resteACents: 0 });
    expect(m.create).toHaveBeenCalledTimes(2);
  });

  it("sans avoir, facture à montant nul : pas de refus ajouté", async () => {
    Object.assign(m, { ttc: 0, ht: 0, tva: 0 });
    await expect(encaisser(1000)).resolves.toMatchObject({ statut: "payee" });
    expect(m.create).toHaveBeenCalledTimes(1);
  });
});
