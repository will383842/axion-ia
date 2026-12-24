/** Reprise d'historique : le régime de TVA de la pièce d'origine est enregistré tel quel. */
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockCreate = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: { factureFormation: { create: (...a: unknown[]) => mockCreate(...a) } },
}));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn().mockResolvedValue({ userId: "a", role: "super_admin" }),
  requireHabilitation: vi.fn().mockResolvedValue({ userId: "a", role: "super_admin" }),
  logQualiopiActivity: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/server/qualiopi/financements/facture-libre", () => ({
  genererFactureLibre: vi.fn(),
  genererAvoirFacture: vi.fn(),
  enregistrerPaiementFacture: vi.fn(),
}));
vi.mock("@/server/qualiopi/financements/dossier-financement", () => ({
  transitionnerDossier: vi.fn(),
  creerDossierDepuisSession: vi.fn(),
}));

import { importerFacturesHistoriqueAction } from "./facturation-hub";

const facture = (extra: Record<string, unknown> = {}) => ({
  numero: "H-001",
  dateEmission: "2025-03-01",
  clientNom: "Client Exemple",
  montantHtCents: 10000,
  statut: "payee",
  ...extra,
});
const donnees = (i = 0): Record<string, unknown> =>
  (mockCreate.mock.calls[i]?.[0] as { data: Record<string, unknown> }).data;

beforeEach(() => {
  vi.clearAllMocks();
  mockCreate.mockResolvedValue({});
});

describe("importerFacturesHistoriqueAction — regimeTva", () => {
  it("enregistre la franchise d'une facture sans TVA", async () => {
    const r = await importerFacturesHistoriqueAction({
      factures: [facture({ regimeTva: "franchise_293b" })],
    });
    expect(r).toEqual({ data: { importees: 1, ignorees: 0 } });
    expect(donnees()["regimeTva"]).toBe("franchise_293b");
  });

  it("sans régime : l'objet Prisma est celui d'avant", async () => {
    await importerFacturesHistoriqueAction({ factures: [facture()] });
    const date = new Date("2025-03-01");
    expect(donnees()).toStrictEqual({
      numero: "H-001",
      estImportee: true,
      destinataire: "entreprise",
      destinataireNom: "Client Exemple",
      montantHtCents: 10000,
      montantTtcCents: 10000,
      montantTvaCents: 0,
      tvaExoneree: true,
      lignes: [],
      statut: "payee",
      emiseAt: date,
      paidAt: date,
    });
  });

  it.each(["exoneration_261", "franchise_293b"])(
    "refuse %s avec une TVA non nulle, sans rien écrire",
    async (regimeTva) => {
      const r = await importerFacturesHistoriqueAction({
        factures: [facture(), facture({ numero: "H-002", montantTtcCents: 12000, regimeTva })],
      });
      expect(r).toMatchObject({ error: expect.stringContaining("H-002") });
      expect(mockCreate).not.toHaveBeenCalled();
    },
  );

  it("avoir négatif : refusé avec TVA, accepté sans", async () => {
    const avoir = { numero: "H-AV1", montantHtCents: -10000, regimeTva: "franchise_293b" };
    const refus = await importerFacturesHistoriqueAction({
      factures: [facture({ ...avoir, montantTtcCents: -12000 })],
    });
    expect(refus).toMatchObject({ error: expect.stringContaining("H-AV1") });
    expect(mockCreate).not.toHaveBeenCalled();

    await importerFacturesHistoriqueAction({
      factures: [facture({ ...avoir, montantTtcCents: -10000 })],
    });
    expect(donnees()["regimeTva"]).toBe("franchise_293b");
  });

  it("assujetti à TVA nulle reste accepté", async () => {
    await importerFacturesHistoriqueAction({ factures: [facture({ regimeTva: "assujetti" })] });
    expect(donnees()["regimeTva"]).toBe("assujetti");
  });

  it("refuse un régime inconnu", async () => {
    const r = await importerFacturesHistoriqueAction({
      factures: [facture({ regimeTva: "exempte" })],
    });
    expect(r).toHaveProperty("error");
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("un doublon reste ignoré", async () => {
    mockCreate.mockRejectedValueOnce(Object.assign(new Error("doublon"), { code: "P2002" }));
    const r = await importerFacturesHistoriqueAction({
      factures: [facture({ regimeTva: "franchise_293b" })],
    });
    expect(r).toEqual({ data: { importees: 0, ignorees: 1 } });
  });
});
