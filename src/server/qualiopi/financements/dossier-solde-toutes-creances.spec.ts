/**
 * Lot A8c — un dossier n'est « paiement reçu » que quand TOUT ce qu'il doit
 * rapporter est facturé ET payé.
 *
 * 🔴 Défaut constaté à l'audit : en subrogation avec accord partiel, la facture
 * de l'OPCO payée suffisait à passer le dossier `paiement_recu` alors que le
 * reste à charge de l'entreprise n'était pas encore facturé : le pilotage
 * annonçait soldée une affaire dont une créance n'était même pas réclamée.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  updateMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    dossierFinancement: {
      findUnique: vi.fn(async () => m.dossier),
      updateMany: (a: unknown) => m.updateMany(a),
    },
  },
}));

import { marquerPaiementRecuSiSoldee } from "./dossier-financement";

const creance = (
  factureFormationId: string | null,
  montantAttenduCents = 50000,
  factureFormation: unknown = null,
) => ({
  factureFormationId,
  montantAttenduCents,
  factureFormation,
});
const facture = (statut: string, avoirs: unknown[] = []) => ({
  statut,
  montantHtCents: 50000,
  montantTvaCents: 10000,
  montantTtcCents: 60000,
  avoirs,
});
const avoir = (ht: number, surcharge: object = {}) => ({
  statut: "emise",
  montantHtCents: -ht,
  montantTvaCents: -ht / 5,
  montantTtcCents: -ht * 1.2,
  gesteCommercial: false,
  ...surcharge,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.updateMany.mockResolvedValue({ count: 1 });
});

describe("marquerPaiementRecuSiSoldee", () => {
  it("🔴 facture OPCO payée mais reste à charge NON facturé → le dossier reste « facturé »", async () => {
    m.dossier = {
      statut: "facture",
      factures: [facture("payee")],
      payeurs: [creance("f-opco", 100000), creance(null, 50000)],
    };
    await marquerPaiementRecuSiSoldee("dos-1");
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it("toutes les créances facturées et toutes les factures payées → paiement reçu", async () => {
    m.dossier = {
      statut: "facture",
      factures: [facture("payee"), facture("payee")],
      payeurs: [creance("f-opco", 100000), creance("f-ent", 50000)],
    };
    await marquerPaiementRecuSiSoldee("dos-1");
    expect(m.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ statut: "paiement_recu" }) }),
    );
  });

  it("une créance NULLE non facturée (reste à charge à 0 €) ne retient pas le dossier", async () => {
    m.dossier = {
      statut: "facture",
      factures: [facture("payee")],
      payeurs: [creance("f-opco", 150000), creance(null, 0)],
    };
    await marquerPaiementRecuSiSoldee("dos-1");
    expect(m.updateMany).toHaveBeenCalled();
  });

  it("remboursement : la seule facture (entreprise) payée → paiement reçu", async () => {
    m.dossier = {
      statut: "facture",
      factures: [facture("payee")],
      payeurs: [creance("f-ent", 150000)],
    };
    await marquerPaiementRecuSiSoldee("dos-1");
    expect(m.updateMany).toHaveBeenCalled();
  });

  it("une facture encore partiellement payée → rien ne bouge", async () => {
    m.dossier = {
      statut: "facture",
      factures: [facture("payee"), facture("partiellement_payee")],
      payeurs: [creance("f-opco", 100000), creance("f-ent", 50000)],
    };
    await marquerPaiementRecuSiSoldee("dos-1");
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    ["🔴 accord sans montant, 200 € libérés par un avoir → rien ne bouge", null, 30_000, false],
    [
      "accord avec montant : la part libérée est déjà partagée → paiement reçu",
      30_000,
      30_000,
      true,
    ],
    ["accord sans montant, avoir qui rembourse → paiement reçu", null, 50_000, true],
  ])("%s", async (_cas, montantAccordeCents, recuHtCents, solde) => {
    const f = {
      ...facture("payee", [avoir(20_000)]),
      payments: [{ status: "succeeded", amountCents: recuHtCents * 1.2 }],
    };
    m.dossier = {
      statut: "facture",
      montantAccordeCents,
      factures: [f],
      payeurs: [creance("f-opco", 50_000, f)],
    };
    await marquerPaiementRecuSiSoldee("dos-1");
    expect(m.updateMany).toHaveBeenCalledTimes(solde ? 1 : 0);
  });

  describe("factures éteintes par avoir", () => {
    const eteinte = facture("emise", [avoir(50000)]);
    const solder = async (factures: unknown[], payeurs: unknown[]) => {
      m.dossier = { statut: "facture", factures, payeurs };
      await marquerPaiementRecuSiSoldee("dos-1");
    };

    it("🔴 payée + annulée par avoir + refacturée et payée → paiement reçu", async () => {
      await solder(
        [facture("payee"), eteinte, facture("payee")],
        [creance("f-1", 60000, facture("payee")), creance("f-3", 40000, facture("payee"))],
      );
      expect(m.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "dos-1", statut: "facture" },
          data: expect.objectContaining({ statut: "paiement_recu" }),
        }),
      );
    });

    it("payée puis remboursée par un geste commercial total : l'argent est entré → paiement reçu", async () => {
      await solder([facture("payee", [avoir(50000, { gesteCommercial: true })]), eteinte], []);
      expect(m.updateMany).toHaveBeenCalledTimes(1);
    });

    it("payée + éteinte par un geste commercial total → paiement reçu", async () => {
      const geste = facture("emise", [avoir(50000, { gesteCommercial: true })]);
      await solder(
        [facture("payee"), geste],
        [creance("f-1", 50000, facture("payee")), creance("f-2", 50000, geste)],
      );
      expect(m.updateMany).toHaveBeenCalledTimes(1);
    });

    it.each<[string, unknown[], unknown[]]>([
      ["toutes éteintes, aucune payée", [eteinte, eteinte], []],
      [
        "la seule payée est annulée en entier par avoir, l'autre éteinte",
        [facture("payee", [avoir(50000)]), eteinte],
        [],
      ],
      [
        "part annulée par avoir, pas encore refacturée",
        [facture("payee"), eteinte],
        [creance("f-1", 50000, facture("payee")), creance("f-2", 50000, eteinte)],
      ],
      ["avoir partiel", [facture("payee"), facture("emise", [avoir(20000)])], []],
      [
        "avoir annulé",
        [facture("payee"), facture("emise", [avoir(50000, { statut: "annulee" })])],
        [],
      ],
    ])("%s → rien ne bouge", async (_cas, factures, payeurs) => {
      await solder(factures, payeurs);
      expect(m.updateMany).not.toHaveBeenCalled();
    });
  });
});
