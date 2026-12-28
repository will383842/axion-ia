// @vitest-environment node
/**
 * genererAvoirFacture avec crochets (garantie Journée IA) : transaction forcée, verrou, relecture,
 * annulation sur exception, TTC exact, avoir du reste. Prisma simulé ; le PDF et la numérotation aussi.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const ordre: string[] = [];
  const tx = {
    $executeRaw: vi.fn(async () => {
      ordre.push("verrou");
    }),
    $queryRaw: vi.fn(async () => {
      ordre.push("ligne");
    }),
    garantieJourneeIa: {
      findFirst: vi.fn(async (): Promise<{ id: string } | null> => null),
    },
    payment: {
      findMany: vi.fn(async (): Promise<{ amountCents: number; paidAt: Date | null }[]> => []),
    },
    factureFormation: {
      findUniqueOrThrow: vi.fn(async () => ({
        statut: "emise",
        montantTtcCents: 178_800,
        montantHtCents: 149_000,
      })),
      findMany: vi.fn(
        async (): Promise<{ montantTtcCents: number; gesteCommercial: boolean }[]> => [],
      ),
      update: vi.fn(async () => ({})),
      aggregate: vi.fn(async () => ({ _sum: { montantHtCents: 0 } })),
      create: vi.fn(async (a: { data: Record<string, unknown> }) => {
        ordre.push("create");
        return { id: "avoir-1", numero: a.data["numero"] as string };
      }),
    },
  };
  const prisma = {
    factureFormation: {
      findUniqueOrThrow: vi.fn(),
      aggregate: vi.fn(),
      findMany: vi.fn(async () => []),
      update: vi.fn(async () => ({})),
    },
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  return { ordre, tx, prisma };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/server/qualiopi/numbering/allocate", () => ({
  nextNumero: vi.fn(async () => "AXI-AVO-2026-001"),
}));
vi.mock("@/server/qualiopi/config/site-settings", () => ({
  getQualiopiConfig: vi.fn(async () => 20),
}));
vi.mock("@/lib/legal-identity", () => ({ resolveRibFacture: vi.fn(async () => null) }));
vi.mock("@/server/qualiopi/documents/conformite", () => ({ assertOrganismeComplet: vi.fn() }));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: vi.fn(async () => ({})),
}));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({
  generateDocument: vi.fn(async () => ({ id: "doc-1" })),
}));
vi.mock("@/server/qualiopi/documents/templates/facture", () => ({ FacturePdf: () => null }));
const transactionFait = vi.fn(async (p: unknown, fn: (t: unknown) => unknown) => fn(p));
vi.mock("@/server/partners-sync/producteurs/facturation", () => ({
  transactionFaitFacturation: (...a: [unknown, (t: unknown) => unknown]) => transactionFait(...a),
  emettreFaitFacture: vi.fn(async () => null),
  emettreFaitPaiement: vi.fn(async () => null),
}));

const recalcul = vi.fn(async (_factureId: string) => true);
const pontDossier = vi.fn(async (_dossierId: string) => undefined);
vi.mock("@/server/qualiopi/financements/dossier-financement", () => ({
  marquerPaiementRecuSiSoldee: (id: string) => pontDossier(id),
  reventilerApresAvoir: (id: string) => recalcul(id),
}));
const transmissionOpco = vi.fn();
vi.mock("../transmission-remboursement-opco", () => ({
  preparerTransmissionRemboursementOpco: (id: string) => transmissionOpco(id),
}));

import { genererAvoirFacture } from "../facture-libre";
import { nextNumero } from "@/server/qualiopi/numbering/allocate";

const ORIGINE = {
  id: "fac-1",
  numero: "AXI-FACT-2026-010",
  statut: "payee",
  avoirDeId: null,
  activite: null,
  clientId: "c1",
  refClient: null,
  destinataire: "entreprise",
  destinataireNom: "ACME",
  destinataireSiret: null,
  destinataireTvaIntracom: null,
  destinataireAdresse: null,
  montantHtCents: 149_000,
  montantTvaCents: 29_800,
  montantTtcCents: 178_800,
  regimeTva: "assujetti",
  lignes: [
    { designation: "Journée IA", quantite: 1, prixUnitaireHtCents: 149_000, tauxTvaPercent: 20 },
  ],
  session: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  h.ordre.length = 0;
  h.prisma.factureFormation.findUniqueOrThrow.mockResolvedValue({ ...ORIGINE });
  h.prisma.factureFormation.aggregate.mockResolvedValue({
    _sum: { montantHtCents: 0, montantTvaCents: 0, montantTtcCents: 0 },
  });
  h.tx.factureFormation.aggregate.mockResolvedValue({ _sum: { montantHtCents: 0 } });
});

describe("genererAvoirFacture avec crochets", () => {
  it("transaction FORCÉE : verrou → avant → create → après, dans cet ordre", async () => {
    const r = await genererAvoirFacture(
      { factureId: "fac-1", montantTtcCents: 60_000, motif: "m" },
      {
        avant: async () => void h.ordre.push("avant"),
        apres: async () => void h.ordre.push("apres"),
      },
    );
    expect(h.prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(transactionFait).not.toHaveBeenCalled();
    expect(h.ordre).toEqual(["ligne", "verrou", "avant", "create", "apres"]);
    expect(r).toMatchObject({ montantHtCents: 50_000, montantTtcCents: 60_000 });
  });
  it("TTC = reste, sans avoir antérieur → négation intégrale : 1 788,00 € TTC / 1 490,00 € HT", async () => {
    const r = await genererAvoirFacture(
      { factureId: "fac-1", montantTtcCents: 178_800, motif: "m" },
      { apres: async () => undefined },
    );
    expect(r).toMatchObject({ montantHtCents: 149_000, montantTtcCents: 178_800 });
    const data = h.tx.factureFormation.create.mock.calls[0]?.[0].data;
    expect(data).toMatchObject({
      avoirDeId: "fac-1",
      montantHtCents: -149_000,
      montantTtcCents: -178_800,
    });
  });
  it("une exception dans `apres` remonte (la transaction est annulée par Prisma), pas de PDF", async () => {
    await expect(
      genererAvoirFacture(
        { factureId: "fac-1", montantTtcCents: 60_000, motif: "m" },
        {
          apres: async () => {
            throw new Error("échec garantie");
          },
        },
      ),
    ).rejects.toThrow("échec garantie");
    expect(h.prisma.factureFormation.update).not.toHaveBeenCalled();
  });
  it("une exception dans `avant` empêche toute création", async () => {
    await expect(
      genererAvoirFacture(
        { factureId: "fac-1", montantTtcCents: 60_000, motif: "m" },
        {
          avant: async () => {
            throw new Error("dossier modifié");
          },
        },
      ),
    ).rejects.toThrow("dossier modifié");
    expect(h.tx.factureFormation.create).not.toHaveBeenCalled();
  });
  it("un autre avoir apparu sous verrou → refus « un autre avoir vient d'être émis »", async () => {
    h.tx.factureFormation.aggregate.mockResolvedValue({ _sum: { montantHtCents: -50_000 } });
    await expect(
      genererAvoirFacture(
        { factureId: "fac-1", montantTtcCents: 60_000, motif: "m" },
        { apres: async () => undefined },
      ),
    ).rejects.toThrow(/autre avoir/);
    expect(h.tx.factureFormation.create).not.toHaveBeenCalled();
  });
  it("sans crochet aussi : un autre avoir apparu sous verrou → refus, rien n'est créé", async () => {
    h.tx.factureFormation.aggregate.mockResolvedValue({ _sum: { montantHtCents: -50_000 } });
    await expect(
      genererAvoirFacture({ factureId: "fac-1", montantPartielHtCents: 50_000, motif: "m" }),
    ).rejects.toThrow(
      "Un autre avoir vient d'être émis sur cette facture : recharger la page et recommencer.",
    );
    expect(h.tx.factureFormation.create).not.toHaveBeenCalled();
    expect(h.prisma.$transaction).toHaveBeenCalledTimes(1);
  });
  it("sans crochet : vraie transaction, facture d'origine verrouillée, pas de verrou advisory", async () => {
    await genererAvoirFacture({ factureId: "fac-1", montantPartielHtCents: 50_000, motif: "m" });
    expect(h.prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(transactionFait).not.toHaveBeenCalled();
    expect(h.tx.$executeRaw).not.toHaveBeenCalled();
    expect(h.ordre).toEqual(["ligne", "create"]);
  });
  it("HT et TTC ensemble, TTC > reste, TTC inatteignable : refus avant toute création", async () => {
    await expect(
      genererAvoirFacture({
        factureId: "fac-1",
        montantPartielHtCents: 1,
        montantTtcCents: 1,
        motif: "m",
      }),
    ).rejects.toThrow(/ambigu/);
    await expect(
      genererAvoirFacture({ factureId: "fac-1", montantTtcCents: 178_801, motif: "m" }),
    ).rejects.toThrow(/restant rectifiable/);
    await expect(
      genererAvoirFacture({ factureId: "fac-1", montantTtcCents: 3, motif: "m" }),
    ).rejects.toThrow(/impossible au taux/);
    expect(h.tx.factureFormation.create).not.toHaveBeenCalled();
  });
  it("avoir antérieur puis TTC = reste : HT déduit exactement, jamais d'écart d'un centime", async () => {
    h.prisma.factureFormation.aggregate.mockResolvedValue({
      _sum: { montantHtCents: -50_000, montantTvaCents: -10_000, montantTtcCents: -60_000 },
    });
    h.tx.factureFormation.aggregate.mockResolvedValue({ _sum: { montantHtCents: -50_000 } });
    const r = await genererAvoirFacture(
      { factureId: "fac-1", montantTtcCents: 118_800, motif: "m" },
      { apres: async () => undefined },
    );
    expect(r).toMatchObject({ montantHtCents: 99_000, montantTtcCents: 118_800 });
  });
  it("transaction de l'APPELANT (`tx`) : aucune transaction propre, numéro lu dans cette transaction, PDF différé", async () => {
    const r = await genererAvoirFacture(
      { factureId: "fac-1", montantTtcCents: 60_000, motif: "m" },
      { tx: h.tx as never },
    );
    expect(h.prisma.$transaction).not.toHaveBeenCalled();
    expect(transactionFait).not.toHaveBeenCalled();
    expect(h.ordre).toEqual(["ligne", "verrou", "create"]);
    // Rien n'est validé : pas de PDF ici, l'appelant le produit après commit.
    expect(h.prisma.factureFormation.update).not.toHaveBeenCalled();
    expect(r.documentId).toBeNull();
    expect(typeof r.produirePdf).toBe("function");
    await r.produirePdf?.();
    expect(h.prisma.factureFormation.update).toHaveBeenCalledTimes(1);
  });
  it("avec `tx`, un conflit de numéro n'est PAS rejoué (la transaction est abandonnée) : l'erreur remonte", async () => {
    h.tx.factureFormation.create.mockRejectedValueOnce(
      Object.assign(new Error("dup"), { code: "P2002" }),
    );
    await expect(
      genererAvoirFacture(
        { factureId: "fac-1", montantTtcCents: 60_000, motif: "m" },
        { tx: h.tx as never },
      ),
    ).rejects.toThrow("dup");
    expect(h.tx.factureFormation.create).toHaveBeenCalledTimes(1);
  });
});

describe("genererAvoirFacture : les parts du dossier de financement", () => {
  const total = { factureId: "fac-1", motif: "m" };

  it("recalculées APRÈS la validation de l'avoir, sur la facture d'origine", async () => {
    recalcul.mockImplementationOnce(async () => {
      h.ordre.push("recalcul");
      return true;
    });
    expect((await genererAvoirFacture(total)).partsAJour).toBe(true);
    expect(recalcul.mock.calls).toEqual([["fac-1"]]);
    expect(h.ordre).toEqual(["ligne", "create", "recalcul"]);
  });

  it("geste commercial : jamais, même du montant total", async () => {
    const r = await genererAvoirFacture({ ...total, gesteCommercial: true });
    expect(r.partsAJour).toBe(true);
    expect(recalcul).not.toHaveBeenCalled();
  });

  it("recalcul en échec : l'avoir est rendu avec son numéro, et l'échec avec lui", async () => {
    recalcul.mockResolvedValueOnce(false);
    expect(await genererAvoirFacture(total)).toMatchObject({
      numero: "AXI-AVO-2026-001",
      partsAJour: false,
    });
    expect(h.tx.factureFormation.create).toHaveBeenCalledTimes(1);
  });

  describe("pont vers le dossier de financement", () => {
    beforeEach(() => {
      h.prisma.factureFormation.findUniqueOrThrow.mockResolvedValue({
        ...ORIGINE,
        statut: "emise",
        dossierFinancementId: "dos-1",
      });
      recalcul.mockImplementation(async () => {
        h.ordre.push("recalcul");
        return true;
      });
      pontDossier.mockImplementation(async () => void h.ordre.push("pont"));
    });

    it("avoir total sur une facture jamais encaissée : prévenu APRÈS le recalcul des parts", async () => {
      const r = await genererAvoirFacture(total);
      expect(r.soldeeParAvoir).toBe(false);
      expect(pontDossier.mock.calls).toEqual([["dos-1"]]);
      expect(h.ordre).toEqual(["ligne", "create", "recalcul", "pont"]);
    });

    it("recalcul en échec : jamais prévenu, une part libérée n'est portée par aucune créance", async () => {
      recalcul.mockResolvedValueOnce(false);
      expect(await genererAvoirFacture(total)).toMatchObject({ partsAJour: false });
      expect(pontDossier).not.toHaveBeenCalled();
    });

    it("geste commercial : prévenu aussi, sans recalcul", async () => {
      await genererAvoirFacture({ ...total, gesteCommercial: true });
      expect(h.ordre).toEqual(["ligne", "create", "pont"]);
    });

    it("transaction de l'appelant, ou facture sans dossier : jamais", async () => {
      await genererAvoirFacture(total, { tx: h.tx as never });
      h.prisma.factureFormation.findUniqueOrThrow.mockResolvedValue({
        ...ORIGINE,
        dossierFinancementId: null,
      });
      await genererAvoirFacture(total);
      expect(pontDossier).not.toHaveBeenCalled();
    });
  });

  it("transaction de l'appelant : rien avant sa validation, il lance le recalcul lui-même", async () => {
    const r = await genererAvoirFacture(total, { tx: h.tx as never });
    expect(recalcul).not.toHaveBeenCalled();
    recalcul.mockResolvedValueOnce(false);
    expect(await r.recalculerParts?.()).toBe(false);
    expect(recalcul.mock.calls).toEqual([["fac-1"]]);
  });
});

describe("genererAvoirFacture : l'avoir éteint le reste dû (AU32)", () => {
  /** 1 788,00 € TTC ; avoir de 600,00 € TTC : reste dû net 1 188,00 €. */
  const AVOIR = { montantTtcCents: -60_000, gesteCommercial: false };
  const passe = (o: {
    statut?: string;
    encaisse?: number;
    payeLe?: Date;
    avoirs?: (typeof AVOIR)[];
  }) => {
    h.tx.factureFormation.findUniqueOrThrow.mockResolvedValue({
      statut: o.statut ?? "partiellement_payee",
      montantTtcCents: 178_800,
      montantHtCents: 149_000,
    });
    h.tx.factureFormation.findMany.mockResolvedValue(o.avoirs ?? [AVOIR]);
    const encaisse = o.encaisse ?? 118_800;
    h.tx.payment.findMany.mockResolvedValue(
      encaisse > 0
        ? [{ amountCents: encaisse, paidAt: o.payeLe ?? new Date("2026-01-05T10:00:00Z") }]
        : [],
    );
  };
  const emettre = (options?: Parameters<typeof genererAvoirFacture>[1]) =>
    genererAvoirFacture({ factureId: "fac-1", montantTtcCents: 60_000, motif: "m" }, options);

  beforeEach(() => {
    h.prisma.factureFormation.findUniqueOrThrow.mockResolvedValue({
      ...ORIGINE,
      statut: "partiellement_payee",
      dossierFinancementId: "dos-1",
    });
  });

  it.each(["emise", "partiellement_payee", "en_retard"])(
    "facture %s : passe `payee`, à la date de l'avoir ; dossier prévenu, aucune transmission OPCO",
    async (statut) => {
      passe({ statut });
      const avant = Date.now();
      await emettre();
      expect(h.tx.factureFormation.update).toHaveBeenCalledTimes(1);
      const [appel] = h.tx.factureFormation.update.mock.calls[0] as unknown as [
        { where: unknown; data: { statut: string; paidAt: Date } },
      ];
      expect(appel.where).toEqual({ id: "fac-1" });
      expect(appel.data.statut).toBe("payee");
      expect(appel.data.paidAt.getTime()).toBeGreaterThanOrEqual(avant);
      expect(pontDossier).toHaveBeenCalledWith("dos-1");
      expect(transmissionOpco).not.toHaveBeenCalled();
    },
  );

  it("encaissement daté après l'avoir : `paidAt` = la date de solde, plus tardive", async () => {
    const plusTard = new Date("2099-01-01T00:00:00Z");
    passe({ payeLe: plusTard });
    await emettre();
    expect(h.tx.factureFormation.update).toHaveBeenCalledWith({
      where: { id: "fac-1" },
      data: { statut: "payee", paidAt: plusTard },
    });
  });

  it("avec `tx` de l'appelant (remboursement) : jamais soldée, pas de pont dossier", async () => {
    passe({});
    const r = await emettre({ tx: h.tx as never });
    expect(h.tx.factureFormation.update).not.toHaveBeenCalled();
    expect(pontDossier).not.toHaveBeenCalled();
    expect(r.soldeeParAvoir).toBe(false);
  });

  it("le résultat dit si la facture a été soldée", async () => {
    passe({});
    expect((await emettre()).soldeeParAvoir).toBe(true);
    passe({ encaisse: 100_000 });
    expect((await emettre()).soldeeParAvoir).toBe(false);
  });

  it("remboursement de garantie déjà porté par la facture : un avoir ordinaire ne la solde pas", async () => {
    passe({});
    h.tx.factureFormation.findUniqueOrThrow.mockResolvedValue({
      statut: "partiellement_payee",
      montantTtcCents: 178_800,
      montantHtCents: 149_000,
      devisId: "dev-1",
    } as never);
    h.tx.factureFormation.findMany.mockResolvedValue([{ id: "avoir-0", ...AVOIR }] as never);
    h.tx.garantieJourneeIa.findFirst.mockResolvedValueOnce({ id: "g-1" });
    await emettre();
    expect(h.tx.factureFormation.update).not.toHaveBeenCalled();
    expect(h.tx.garantieJourneeIa.findFirst).toHaveBeenCalledWith({
      where: {
        decision: "remboursement",
        avoirId: { not: null },
        OR: [
          { avoirId: { in: ["avoir-0"] } },
          { factureId: "fac-1" },
          { facture: { devisId: "dev-1" } },
        ],
      },
      select: { id: true },
    });
  });

  it("remboursement relié par la mission seule (sans devis) : un avoir ordinaire ne la solde pas", async () => {
    passe({});
    h.tx.factureFormation.findUniqueOrThrow.mockResolvedValue({
      statut: "partiellement_payee",
      montantTtcCents: 178_800,
      montantHtCents: 149_000,
      devisId: null,
      auditMissionId: "mis-1",
    } as never);
    h.tx.factureFormation.findMany.mockResolvedValue([{ id: "avoir-0", ...AVOIR }] as never);
    h.tx.garantieJourneeIa.findFirst.mockResolvedValueOnce({ id: "g-1" });
    await emettre();
    expect(h.tx.factureFormation.update).not.toHaveBeenCalled();
    expect(h.tx.garantieJourneeIa.findFirst).toHaveBeenCalledWith({
      where: {
        decision: "remboursement",
        avoirId: { not: null },
        OR: [{ avoirId: { in: ["avoir-0"] } }, { factureId: "fac-1" }, { auditMissionId: "mis-1" }],
      },
      select: { id: true },
    });
  });

  it("ni devis ni mission : aucune facture étrangère n'est rapprochée", async () => {
    passe({});
    h.tx.factureFormation.findUniqueOrThrow.mockResolvedValue({
      statut: "partiellement_payee",
      montantTtcCents: 178_800,
      montantHtCents: 149_000,
      devisId: null,
      auditMissionId: null,
    } as never);
    h.tx.factureFormation.findMany.mockResolvedValue([{ id: "avoir-0", ...AVOIR }] as never);
    await emettre();
    expect(h.tx.garantieJourneeIa.findFirst).toHaveBeenCalledWith({
      where: {
        decision: "remboursement",
        avoirId: { not: null },
        OR: [{ avoirId: { in: ["avoir-0"] } }, { factureId: "fac-1" }],
      },
      select: { id: true },
    });
    expect(h.tx.factureFormation.update).toHaveBeenCalledTimes(1);
  });

  it("TTC non renseigné (facture et avoirs) : le repli est HT + TVA", async () => {
    passe({});
    const sansTtc = { statut: "partiellement_payee", montantTtcCents: null };
    h.tx.factureFormation.findUniqueOrThrow.mockResolvedValue({
      ...sansTtc,
      montantHtCents: 149_000,
      montantTvaCents: 29_800,
    } as never);
    h.tx.factureFormation.findMany.mockResolvedValue([
      {
        montantTtcCents: null,
        montantHtCents: -50_000,
        montantTvaCents: -10_000,
        gesteCommercial: false,
      },
    ] as never);
    // Dû net 178 800 − 60 000 = 118 800 : couvert. Un cent de moins encaissé : ouvert.
    h.tx.payment.findMany.mockResolvedValue([{ amountCents: 118_799, paidAt: null }]);
    await emettre();
    expect(h.tx.factureFormation.update).not.toHaveBeenCalled();
    h.tx.payment.findMany.mockResolvedValue([{ amountCents: 118_800, paidAt: null }]);
    await emettre();
    expect(h.tx.factureFormation.update).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["avoir total", { avoirs: [{ montantTtcCents: -178_800, gesteCommercial: false }] }],
    ["reste dû > 0", { encaisse: 100_000 }],
    ["jamais encaissée", { encaisse: 0 }],
    ["déjà payée", { statut: "payee" }],
    ["annulée", { statut: "annulee" }],
    ["geste commercial (cet avoir)", { avoirs: [{ ...AVOIR, gesteCommercial: true }] }],
    [
      "geste commercial (avoir précédent)",
      { avoirs: [{ montantTtcCents: -1, gesteCommercial: true }, AVOIR] },
    ],
  ])("%s : aucune mise à jour du statut de la facture", async (_cas, o) => {
    passe(o);
    await emettre();
    expect(h.tx.factureFormation.create).toHaveBeenCalledTimes(1);
    expect(h.tx.factureFormation.update).not.toHaveBeenCalled();
  });

  it.each([
    ["tout le HT annulé, 1 centime de TTC resté par l'arrondi", -5001, -6001, -5002, -6002, 0],
    ["avoir partiel qui éteint le reste dû", -2000, -2400, -3834, -4600, 1],
  ])("%s", async (_cas, ht1, ttc1, ht2, ttc2, soldes) => {
    passe({ encaisse: 5_004 });
    h.tx.factureFormation.findUniqueOrThrow.mockResolvedValue({
      statut: "partiellement_payee",
      montantTtcCents: 12_004,
      montantHtCents: 10_003,
      montantTvaCents: 2_001,
    } as never);
    h.tx.factureFormation.findMany.mockResolvedValue([
      { montantHtCents: ht1, montantTtcCents: ttc1, gesteCommercial: false },
      { montantHtCents: ht2, montantTtcCents: ttc2, gesteCommercial: false },
    ] as never);
    await emettre();
    expect(h.tx.factureFormation.update).toHaveBeenCalledTimes(soldes);
  });
});

describe("genererAvoirFacture : facture importée, sans lignes", () => {
  /** Montants fictifs : 1 000,00 € HT, 200,00 € de TVA, 1 200,00 € TTC. */
  const SANS_LIGNES = {
    ...ORIGINE,
    statut: "emise",
    montantHtCents: 100_000,
    montantTvaCents: 20_000,
    montantTtcCents: 120_000,
    lignes: [],
  };
  const origine = (o: Partial<Record<keyof typeof SANS_LIGNES, unknown>> = {}) =>
    h.prisma.factureFormation.findUniqueOrThrow.mockResolvedValue({ ...SANS_LIGNES, ...o });
  const creee = () => h.tx.factureFormation.create.mock.calls[0]?.[0].data;
  const rienNEstEmis = () => {
    expect(h.tx.factureFormation.create).not.toHaveBeenCalled();
    expect(nextNumero).not.toHaveBeenCalled();
  };

  it("avoir partiel de 500,00 € HT : la TVA de la facture est rectifiée", async () => {
    origine();
    await genererAvoirFacture({ factureId: "fac-1", montantPartielHtCents: 50_000, motif: "m" });
    expect(creee()).toMatchObject({
      montantHtCents: -50_000,
      montantTvaCents: -10_000,
      montantTtcCents: -60_000,
    });
  });

  it("avoir total : l'opposé exact de la facture, en une seule ligne", async () => {
    origine();
    await genererAvoirFacture({ factureId: "fac-1", motif: "m" });
    expect(creee()).toMatchObject({
      montantHtCents: -100_000,
      montantTvaCents: -20_000,
      montantTtcCents: -120_000,
      lignes: [
        {
          designation: "Avoir — Facture AXI-FACT-2026-010",
          quantite: 1,
          prixUnitaireHtCents: -100_000,
          tauxTvaPercent: 20,
        },
      ],
    });
  });

  it("saisie TTC partielle de 600,00 € : TTC de l'avoir exactement 600,00 €", async () => {
    origine();
    const r = await genererAvoirFacture({
      factureId: "fac-1",
      montantTtcCents: 60_000,
      motif: "m",
    });
    expect(r.montantTtcCents).toBe(60_000);
    expect(creee()).toMatchObject({ montantHtCents: -50_000, montantTtcCents: -60_000 });
  });

  it("taux de 10 % reconnu", async () => {
    origine({ montantTvaCents: 10_000, montantTtcCents: 110_000 });
    await genererAvoirFacture({ factureId: "fac-1", montantPartielHtCents: 50_000, motif: "m" });
    expect(creee()).toMatchObject({ montantTvaCents: -5_000, montantTtcCents: -55_000 });
  });

  it("TVA issue d'un mélange de taux : refus, aucun numéro", async () => {
    origine({ montantTvaCents: 15_000, montantTtcCents: 115_000 });
    await expect(genererAvoirFacture({ factureId: "fac-1", motif: "m" })).rejects.toThrow(
      /non déterminable/,
    );
    rienNEstEmis();
  });

  it("TVA à 0 et régime `assujetti` : refus, ni écriture ni numéro", async () => {
    origine({ montantTvaCents: 0, montantTtcCents: 100_000 });
    await expect(genererAvoirFacture({ factureId: "fac-1", motif: "m" })).rejects.toThrow(
      /TVA n'est pas renseignée/,
    );
    rienNEstEmis();
  });

  it("TVA à 0 et régime exonéré : avoir à 0 de TVA accepté", async () => {
    origine({ montantTvaCents: 0, montantTtcCents: 100_000, regimeTva: "exoneration_261" });
    await genererAvoirFacture({ factureId: "fac-1", motif: "m" });
    expect(creee()).toMatchObject({
      montantHtCents: -100_000,
      montantTvaCents: 0,
      montantTtcCents: -100_000,
    });
  });

  it.each([
    [
      "TVA à un centime du taux",
      { montantHtCents: 100_003, montantTvaCents: 20_000, montantTtcCents: 120_003 },
    ],
    ["TTC différent de HT + TVA", { montantTtcCents: 120_001 }],
  ])("avoir total, %s : refus plutôt qu'un avoir approché", async (_cas, montants) => {
    origine(montants);
    await expect(genererAvoirFacture({ factureId: "fac-1", motif: "m" })).rejects.toThrow(
      /au centime/,
    );
    rienNEstEmis();
  });

  it("HT d'origine nul : refus sans numéro", async () => {
    origine({ montantHtCents: 0, montantTvaCents: 0, montantTtcCents: 0 });
    await expect(genererAvoirFacture({ factureId: "fac-1", motif: "m" })).rejects.toThrow(
      /invalide/,
    );
    rienNEstEmis();
  });

  it("lignes dont le total est nul : jamais d'avoir à 0, aucun numéro", async () => {
    origine({ lignes: [{ designation: "Offert", quantite: 1, prixUnitaireHtCents: 0 }] });
    await expect(genererAvoirFacture({ factureId: "fac-1", motif: "m" })).rejects.toThrow(
      /montant HT/,
    );
    rienNEstEmis();
  });

  it("avoir total à un demi-centime de TVA (10 %) : accepté et exact", async () => {
    origine({ montantHtCents: 100_005, montantTvaCents: 10_001, montantTtcCents: 110_006 });
    await genererAvoirFacture({ factureId: "fac-1", motif: "m" });
    expect(creee()).toMatchObject({
      montantHtCents: -100_005,
      montantTvaCents: -10_001,
      montantTtcCents: -110_006,
    });
  });

  /** TVA à un centime sous le taux : tout le HT recalculé dépasserait la facture. */
  const UN_CENTIME = {
    montantHtCents: 100_003,
    montantTvaCents: 20_000,
    montantTtcCents: 120_003,
  };
  const dejaAvoir = (ht: number, tva: number) => {
    h.prisma.factureFormation.aggregate.mockResolvedValue({
      _sum: { montantHtCents: ht, montantTvaCents: tva, montantTtcCents: ht + tva },
    });
    h.tx.factureFormation.aggregate.mockResolvedValue({ _sum: { montantHtCents: ht } });
  };

  it("partiel égal à tout le HT, un centime au-delà du TTC : refus, aucun numéro", async () => {
    origine(UN_CENTIME);
    await expect(
      genererAvoirFacture({ factureId: "fac-1", montantPartielHtCents: 100_003, motif: "m" }),
    ).rejects.toThrow(/montant HT inférieur d'un centime/);
    rienNEstEmis();
  });

  it("même refus après un premier avoir partiel", async () => {
    origine(UN_CENTIME);
    dejaAvoir(-50_000, -10_000);
    await expect(
      genererAvoirFacture({ factureId: "fac-1", montantPartielHtCents: 50_003, motif: "m" }),
    ).rejects.toThrow(/montant HT inférieur d'un centime/);
    rienNEstEmis();
  });

  it("un centime de HT en moins : l'avoir passe sans dépasser la facture", async () => {
    origine(UN_CENTIME);
    await genererAvoirFacture({ factureId: "fac-1", montantPartielHtCents: 100_002, motif: "m" });
    expect(creee()).toMatchObject({ montantTtcCents: -120_002 });
  });

  it("avoirs successifs à 20 % : le second solde au centime", async () => {
    origine({ montantHtCents: 100_003, montantTvaCents: 20_001, montantTtcCents: 120_004 });
    await genererAvoirFacture({ factureId: "fac-1", montantPartielHtCents: 50_000, motif: "m" });
    expect(creee()).toMatchObject({ montantTtcCents: -60_000 });
    h.tx.factureFormation.create.mockClear();
    dejaAvoir(-50_000, -10_000);
    await genererAvoirFacture({ factureId: "fac-1", montantPartielHtCents: 50_003, motif: "m" });
    expect(creee()).toMatchObject({
      montantHtCents: -50_003,
      montantTvaCents: -10_001,
      montantTtcCents: -60_004,
    });
  });

  it("`lignes: null` se traite comme une liste vide", async () => {
    origine({ lignes: null });
    await genererAvoirFacture({ factureId: "fac-1", motif: "m" });
    expect(creee()).toMatchObject({ montantHtCents: -100_000, montantTtcCents: -120_000 });
  });

  it("l'avoir est créé `emise`, jamais en brouillon", async () => {
    // `factureEteinteParAvoir` en dépend : elle compte tout avoir non annulé comme acquis.
    origine();
    await genererAvoirFacture({ factureId: "fac-1", motif: "m" });
    expect(creee()).toMatchObject({ statut: "emise" });
  });
});
