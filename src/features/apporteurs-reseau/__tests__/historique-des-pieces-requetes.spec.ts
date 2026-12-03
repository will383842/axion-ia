import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  pieces: vi.fn(),
  admins: vi.fn(),
  une: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    pieceApporteur: { findMany: m.pieces, findFirst: m.une },
    adminUser: { findMany: m.admins },
  },
}));
vi.mock("../pieces-chiffrement", () => ({ lireContenuPiece: (b: Buffer) => b }));

import { lireOctetsPiece, lirePiecesHistorique } from "../requetes-console";

beforeEach(() => vi.clearAllMocks());

describe("historique des pièces", () => {
  it("rend toutes les versions, sans filtre sur remplaceeAt, et nomme l'admin déposant", async () => {
    m.pieces.mockResolvedValue([
      {
        id: "a",
        type: "autre",
        libelle: "Procuration",
        nomFichier: "x.pdf",
        statut: "deposee",
        deposeeAt: new Date(),
        remplaceeAt: new Date(),
        purgeeAt: null,
        deposeeParAdminId: "adm",
      },
      {
        id: "b",
        type: "identite",
        libelle: null,
        nomFichier: "y.jpg",
        statut: "conforme",
        deposeeAt: new Date(),
        remplaceeAt: null,
        purgeeAt: new Date(),
        deposeeParAdminId: null,
      },
    ]);
    m.admins.mockResolvedValue([{ id: "adm", name: "Alice" }]);
    const r = await lirePiecesHistorique("app");
    expect(m.pieces.mock.calls[0]![0].where).toEqual({ apporteurId: "app" });
    expect(r[0]).toMatchObject({ deposeePar: "Alice", purgee: false });
    expect(r[1]).toMatchObject({ deposeePar: null, purgee: true });
  });

  it("la lecture d'octets sert une pièce remplacée (non purgée)", async () => {
    m.une.mockResolvedValue({
      nomFichier: "old.pdf",
      typeMime: "application/pdf",
      purgeeAt: null,
      contenu: { octets: Buffer.from("x") },
    });
    expect(await lireOctetsPiece("app", "p")).not.toBeNull();
    expect(m.une.mock.calls[0]![0].where).toEqual({ id: "p", apporteurId: "app" });
  });
});
