// C8 : « Payée » ou « À venir » sur chaque facture, lu sur les lignes de la base. Données inventées.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Ligne = {
  id: string;
  apporteurId: string;
  autofactureNumero: string;
  avoirNumero: string | null;
  statut: string;
  activite: string;
  palier: string | null;
  verseeAt: Date | null;
};
const base = vi.hoisted(() => ({ lignes: [] as unknown[] }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    commissionApporteur: {
      findMany: vi.fn(
        async ({
          where,
        }: {
          where: { apporteurId: string; autofactureNumero: { in: string[] } };
        }) =>
          (base.lignes as Ligne[]).filter(
            (l) =>
              l.apporteurId === where.apporteurId &&
              where.autofactureNumero.in.includes(l.autofactureNumero),
          ),
      ),
    },
  },
}));
vi.mock("@/features/apporteurs-reseau/tva-pieces", () => ({
  piecesFigees: async () => new Map(),
}));

import { lireEtatsPieces } from "../montants-pieces";

const F = "AXI-APP-2026-0101";
let n = 0;
const ligne = (o: Partial<Ligne> = {}): Ligne => ({
  id: `l${++n}`,
  apporteurId: "a",
  autofactureNumero: F,
  avoirNumero: null,
  statut: "due",
  activite: "formation",
  palier: null,
  verseeAt: null,
  ...o,
});
const versee = (o: Partial<Ligne> = {}) =>
  ligne({ statut: "versee", verseeAt: new Date("2026-12-05"), ...o });
const etat = async () =>
  (await lireEtatsPieces("a", [{ numero: F, genre: "facture", le: null }])).get(F);

beforeEach(() => {
  base.lignes = [];
});

describe("l'état d'une facture", () => {
  it("toutes les lignes versées : payée", async () => {
    base.lignes = [versee(), versee()];
    expect(await etat()).toBe("payee");
  });

  it("une ligne due, même à côté d'une versée : à venir", async () => {
    base.lignes = [versee(), ligne()];
    expect(await etat()).toBe("a_venir");
  });

  it("les lignes annulées, retenues et les reprises ne comptent pas", async () => {
    base.lignes = [
      versee(),
      ligne({ statut: "annulee" }),
      ligne({ statut: "retenue" }),
      ligne({ statut: "reprise", avoirNumero: "AXI-APP-2026-0102" }),
    ];
    expect(await etat()).toBe("payee");
  });

  it("une ligne neutralisée par un avoir ne reste pas « à venir »", async () => {
    const neutralisee = ligne();
    base.lignes = [
      neutralisee,
      ligne({
        statut: "reprise",
        activite: "neutralisation",
        palier: `reprise-de:${neutralisee.id}`,
        avoirNumero: "AXI-APP-2026-0102",
      }),
    ];
    expect(await etat()).toBeUndefined();
  });

  it("aucune ligne, ou les lignes d'un autre : aucun état", async () => {
    expect(await etat()).toBeUndefined();
    base.lignes = [versee({ apporteurId: "b" })];
    expect(await etat()).toBeUndefined();
  });

  it("un avoir n'a pas d'état", async () => {
    base.lignes = [versee()];
    const r = await lireEtatsPieces("a", [{ numero: F, genre: "avoir", le: null }]);
    expect(r.size).toBe(0);
  });
});
