import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: [] as unknown[],
  factures: [] as Array<Record<string, unknown>>,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    commissionApporteur: { findMany: async () => h.lignes },
    factureFormation: {
      findMany: async (arg: {
        where: { id?: { in: string[] }; devisId?: { in: string[] }; avoirDeId?: { in: string[] } };
      }) => {
        const w = arg.where;
        if (w.id) return h.factures.filter((f) => w.id!.in.includes(f["id"] as string));
        if (w.devisId)
          return h.factures.filter(
            (f) => w.devisId!.in.includes(f["devisId"] as string) && f["avoirDeId"] === null,
          );
        return h.factures.filter((f) => w.avoirDeId!.in.includes(f["avoirDeId"] as string));
      },
    },
  },
}));

import { lireVentes } from "../ventes";

const paye = new Date("2027-03-10T10:00:00Z");
const facture = (id: string, ht: number, x: Record<string, unknown> = {}) => ({
  id,
  devisId: null,
  statut: "payee",
  avoirDeId: null,
  montantHtCents: ht,
  emiseAt: paye,
  paidAt: paye,
  ...x,
});
const ligne = (factureId: string, activite = "formation") => ({
  apporteurId: "a",
  factureId,
  activite,
});

describe("ventes d'un apporteur", () => {
  beforeEach(() => {
    h.lignes = [];
    h.factures = [];
  });

  it("avoir déduit, avoir annulé ignoré", async () => {
    h.lignes = [ligne("f1")];
    h.factures = [
      facture("f1", 1_000),
      facture("av", -400, { avoirDeId: "f1", statut: "emise" }),
      facture("av2", -600, { avoirDeId: "f1", statut: "annulee" }),
    ];
    expect(await lireVentes()).toEqual([{ apporteurId: "a", payeeAt: paye, htCents: 600 }]);
  });

  it("acompte et solde d'un même devis : les deux, une fois chacun", async () => {
    h.lignes = [ligne("solde"), ligne("acompte")];
    h.factures = [
      facture("acompte", 300, { devisId: "d" }),
      facture("solde", 700, { devisId: "d" }),
    ];
    const v = await lireVentes();
    expect(v.map((x) => x.htCents).sort()).toEqual([300, 700]);
  });

  it("une seule commission sur le solde : l'acompte du même devis compte aussi", async () => {
    h.lignes = [ligne("solde")];
    h.factures = [
      facture("acompte", 300, { devisId: "d" }),
      facture("solde", 700, { devisId: "d" }),
    ];
    expect((await lireVentes()).map((x) => x.htCents).sort()).toEqual([300, 700]);
  });

  it("facture non payée, prime, identifiant sans facture : aucune vente", async () => {
    h.lignes = [ligne("f1"), ligne("f2", "prime_challenge"), ligne("sans-facture")];
    h.factures = [facture("f1", 500, { statut: "emise", paidAt: null }), facture("f2", 500)];
    expect(await lireVentes()).toEqual([]);
  });

  it("liste d'apporteurs vide : aucune lecture", async () => {
    h.lignes = [ligne("f1")];
    expect(await lireVentes([])).toEqual([]);
  });
});
