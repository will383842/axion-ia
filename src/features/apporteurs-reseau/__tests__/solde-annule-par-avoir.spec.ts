// Un devis signé dont une facture non payée est annulée par avoir n'est plus « entièrement facturé »
// (même règle que la console des devis : `factureEteinteSansPaiement`). Montants inventés.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { devisFindMany, factureCount } = vi.hoisted(() => ({
  devisFindMany: vi.fn(),
  factureCount: vi.fn(async () => 0),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationEntreprise: { findMany: async () => [] },
    client: { findMany: async () => [{ id: "c1", siret: null, statut: "prospect" }] },
    factureFormation: { count: factureCount },
    devis: { count: async () => 0, findMany: (...a: unknown[]) => devisFindMany(...a) },
  },
}));
vi.mock("../reservation-presentation", () => ({
  lireIdsEnGrace: async () => [],
  lireReservations: async () => new Map(),
}));
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return { ...vrai, lireEtablissements: async () => new Map() };
});

import { lireSignalements, signalementDejaConnue } from "../signalements-presentation";

const MAINT = new Date("2026-12-21T10:00:00Z");

type Avoir = { statut: string; montantHtCents: number; gesteCommercial: boolean };
const avoir = (montantHtCents: number, plus: Partial<Avoir> = {}): Avoir => ({
  statut: "emise",
  montantHtCents,
  gesteCommercial: false,
  ...plus,
});
const facture = (
  montantHtCents: number,
  statut: string,
  avoirs: Avoir[] = [],
  paiements: string[] = statut === "payee" ? ["succeeded"] : [],
) => ({ statut, montantHtCents, avoirs, payments: paiements.map((status) => ({ status })) });

// Devis de 1 000,00 € HT : acompte 300,00 payé, solde 700,00.
const ACOMPTE = facture(30_000, "payee");
const devis = (...factures: unknown[]) => [
  {
    acceptedAt: new Date("2024-01-10T10:00:00Z"),
    montantTotalHtCents: 100_000,
    facturesFormation: factures,
  },
];
const signalements = () => lireSignalements("649690104", MAINT);
const NON_FACTURE = [{ type: "devis_signe_non_facture", nombre: 1, soldeAnnule: true }];

beforeEach(() => devisFindMany.mockReset());

describe("devis signé et solde annulé par avoir", () => {
  it("solde non payé, annulé en entier par un avoir : devis non entièrement facturé", async () => {
    // 300,00 comptés sur 1 000,00.
    devisFindMany.mockResolvedValue(devis(ACOMPTE, facture(70_000, "emise", [avoir(-70_000)])));
    const s = await signalements();
    expect(s).toEqual(NON_FACTURE);
    // L'équipe juge : jamais « déjà connue » d'office.
    expect(s.some(signalementDejaConnue)).toBe(false);
  });

  it("les avoirs et les encaissements de chaque facture sont lus", async () => {
    devisFindMany.mockResolvedValue([]);
    await signalements();
    expect(devisFindMany.mock.calls[0]![0]).toMatchObject({
      select: {
        facturesFormation: {
          where: { avoirDeId: null, statut: { notIn: ["brouillon", "annulee"] } },
          select: {
            statut: true,
            montantHtCents: true,
            avoirs: { select: { statut: true, montantHtCents: true, gesteCommercial: true } },
            payments: { select: { status: true } },
          },
        },
      },
    });
  });

  it("un devis à l'acompte seul, un autre au solde annulé : deux signalements, le premier fait foi", async () => {
    devisFindMany.mockResolvedValue([
      ...devis(ACOMPTE),
      ...devis(ACOMPTE, facture(70_000, "emise", [avoir(-70_000)])),
    ]);
    const s = await signalements();
    expect(s).toEqual([{ type: "devis_signe_non_facture", nombre: 1 }, ...NON_FACTURE]);
    expect(s.some(signalementDejaConnue)).toBe(true);
  });

  it("deux avoirs qui couvrent le solde à eux deux : même résultat", async () => {
    devisFindMany.mockResolvedValue(
      devis(ACOMPTE, facture(70_000, "en_retard", [avoir(-50_000), avoir(-20_000)])),
    );
    expect(await signalements()).toEqual(NON_FACTURE);
  });

  it("avoir partiel sur un solde non encaissé : 500,00 restent à facturer, l'équipe juge", async () => {
    devisFindMany.mockResolvedValue(devis(ACOMPTE, facture(70_000, "emise", [avoir(-50_000)])));
    const s = await signalements();
    expect(s).toEqual(NON_FACTURE);
    expect(s.some(signalementDejaConnue)).toBe(false);
  });

  it("solde refait après l'avoir : de nouveau entièrement facturé", async () => {
    devisFindMany.mockResolvedValue(
      devis(ACOMPTE, facture(70_000, "emise", [avoir(-70_000)]), facture(70_000, "emise")),
    );
    expect(await signalements()).toEqual([]);
  });

  it.each([
    ["solde payé, avoir partiel de remboursement", facture(70_000, "payee", [avoir(-50_000)])],
    [
      "solde en partie encaissé, avoir partiel",
      facture(70_000, "partiellement_payee", [avoir(-50_000)], ["succeeded"]),
    ],
    ["avoir en brouillon", facture(70_000, "emise", [avoir(-70_000, { statut: "brouillon" })])],
    ["avoir annulé", facture(70_000, "emise", [avoir(-70_000, { statut: "annulee" })])],
    ["geste commercial", facture(70_000, "emise", [avoir(-70_000, { gesteCommercial: true })])],
    ["solde payé puis remboursé par avoir", facture(70_000, "payee", [avoir(-70_000)])],
    [
      "solde en partie encaissé",
      facture(70_000, "partiellement_payee", [avoir(-70_000)], ["succeeded"]),
    ],
  ])("inchangé : %s", async (_cas, solde) => {
    devisFindMany.mockResolvedValue(devis(ACOMPTE, solde));
    expect(await signalements()).toEqual([]);
  });
});
