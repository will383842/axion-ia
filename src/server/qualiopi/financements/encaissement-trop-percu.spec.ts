/** Un montant plus grand que le reste dû ne s'enregistre pas sans confirmation. */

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
  encaisse: 0,
  nouveau: 0,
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
      // Avant l'écriture : les encaissements antérieurs. Après : antérieurs + celui-ci.
      findMany: vi.fn(async () =>
        [m.encaisse, ...(m.create.mock.calls.length > 0 ? [m.nouveau] : [])].map((c) => ({
          amountCents: c,
          paidAt: new Date("2026-10-20T10:00:00Z"),
        })),
      ),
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

const encaisser = (
  montantCents: number,
  garde?: { confirme?: { resteCents: number; encaisseCents: number } },
) => {
  m.nouveau = montantCents;
  return enregistrerPaiementFacture({
    factureId: "f-1",
    montantCents,
    paidAt: new Date("2026-10-20T10:00:00Z"),
    mode: "manual_wire",
    recordedByAdminId: "u-1",
    gardeTropPercu: garde ?? {},
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  m.encaisse = 0;
});

describe("encaissement plus grand que le reste dû (facture de 1 200 €)", () => {
  it("refusé sans confirmation : rien n'est écrit", async () => {
    await expect(encaisser(9_999_900)).rejects.toMatchObject({
      tropPercu: { montantCents: 9_999_900, resteDuCents: 120_000 },
    });
    expect(m.create).not.toHaveBeenCalled();
    expect(m.update).not.toHaveBeenCalled();
  });

  it("confirmé sur un autre reste dû (écran périmé) : refusé", async () => {
    m.encaisse = 100_000;
    await expect(
      encaisser(120_000, { confirme: { resteCents: 120_000, encaisseCents: 0 } }),
    ).rejects.toMatchObject({
      tropPercu: { resteDuCents: 20_000 },
    });
    expect(m.create).not.toHaveBeenCalled();
  });

  it("vrai trop-perçu confirmé : enregistré", async () => {
    await encaisser(130_000, { confirme: { resteCents: 120_000, encaisseCents: 0 } });
    expect(m.create).toHaveBeenCalledTimes(1);
  });

  it("montant égal au reste dû : aucune confirmation", async () => {
    await encaisser(120_000);
    expect(m.create).toHaveBeenCalledTimes(1);
  });

  it("confirmation rejouée sur une facture déjà soldée (reste dû toujours 0) : refusée", async () => {
    m.encaisse = 120_000;
    const confirmee = { confirme: { resteCents: 0, encaisseCents: 120_000 } };
    await encaisser(5_000, confirmee);
    // Ce que la base contient maintenant ; `mockClear` pour que le double ne compte pas deux fois.
    m.encaisse = 125_000;
    m.create.mockClear();
    await expect(encaisser(5_000, confirmee)).rejects.toMatchObject({
      tropPercu: { resteDuCents: 0, encaisseCents: 125_000 },
    });
    expect(m.create).not.toHaveBeenCalled();
  });
});
