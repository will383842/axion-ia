// Garde « dossier fermé » de `deposerPiece`, DANS la transaction, avant toute écriture.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => {
  const tx = {
    apporteurReseau: { findUnique: vi.fn() },
    pieceApporteur: {
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      create: vi.fn().mockResolvedValue({ id: "nouvelle" }),
    },
    pieceApporteurContenu: { create: vi.fn() },
  };
  return {
    tx,
    prisma: {
      $transaction: vi.fn(async (f: (t: typeof tx) => unknown) => f(tx)),
      apporteurReseau: { findUnique: vi.fn() },
    },
    controle: vi.fn(),
  };
});
vi.mock("@/lib/prisma", () => ({ prisma: m.prisma }));
vi.mock("@/server/pieces/depot-controle", async (orig) => ({
  ...(await orig<object>()),
  controlerPiece: m.controle,
}));
vi.mock("../alerte-vigilance", () => ({ alerterPieceVigilance: vi.fn() }));
vi.mock("../alerte-interne", () => ({ alerteInterne: vi.fn() }));
vi.mock("../pieces-chiffrement", () => ({ chiffrerContenuPiece: (b: Uint8Array) => b }));

import { deposerPiece } from "../donnees";

const MESSAGE = "Ce dossier est fermé : on ne peut plus y ajouter de pièce.";
const octets = new Uint8Array([1, 2, 3]);

beforeEach(() => {
  vi.clearAllMocks();
  m.controle.mockResolvedValue({
    ok: true,
    nomFichier: "p.pdf",
    typeMime: "application/pdf",
    taille: 3,
    sha256: "a".repeat(64),
    octets,
  });
});

function aucuneEcriture() {
  expect(m.tx.pieceApporteur.updateMany).not.toHaveBeenCalled();
  expect(m.tx.pieceApporteur.create).not.toHaveBeenCalled();
  expect(m.tx.pieceApporteurContenu.create).not.toHaveBeenCalled();
}

describe("deposerPiece : dossier fermé", () => {
  it("refusé : tout dépôt est refusé, aucune écriture", async () => {
    m.tx.apporteurReseau.findUnique.mockResolvedValue({ statut: "refuse" });
    for (const type of ["vigilance", "rib"] as const) {
      expect(await deposerPiece("app", type, "p.pdf", octets)).toEqual({
        ok: false,
        message: MESSAGE,
      });
    }
    aucuneEcriture();
  });

  it("résilié + vigilance : accepté", async () => {
    m.tx.apporteurReseau.findUnique.mockResolvedValue({ statut: "resilie" });
    const r = await deposerPiece("app", "vigilance", "p.pdf", octets, new Date());
    expect(r.ok).toBe(true);
    expect(m.tx.pieceApporteur.create).toHaveBeenCalledTimes(1);
  });

  it("résilié + autre type : refusé, aucune écriture", async () => {
    m.tx.apporteurReseau.findUnique.mockResolvedValue({ statut: "resilie" });
    expect(await deposerPiece("app", "rib", "p.pdf", octets)).toEqual({
      ok: false,
      message: MESSAGE,
    });
    aucuneEcriture();
  });

  it("dossier ouvert : dépôt accepté", async () => {
    m.tx.apporteurReseau.findUnique.mockResolvedValue({ statut: "signe" });
    expect((await deposerPiece("app", "rib", "p.pdf", octets)).ok).toBe(true);
  });
});
