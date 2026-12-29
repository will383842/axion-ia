// Dossier signé : une identité ou une RC pro redéposée alerte Williams. Données FICTIVES.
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

import { alerteInterne } from "../alerte-interne";
import { deposerPiece } from "../donnees";

beforeEach(() => {
  vi.clearAllMocks();
  m.controle.mockResolvedValue({
    ok: true,
    nomFichier: "p.pdf",
    typeMime: "application/pdf",
    taille: 3,
    sha256: "a".repeat(64),
    octets: new Uint8Array([1, 2, 3]),
  });
});

describe("pièce redéposée après la signature", () => {
  it.each(["identite", "rc_pro"] as const)(
    "%s : une alerte, sans « contresigner »",
    async (type) => {
      m.tx.apporteurReseau.findUnique.mockResolvedValue({ statut: "signe" });
      m.prisma.apporteurReseau.findUnique.mockResolvedValue({
        statut: "signe",
        prenom: null,
        nom: null,
      });
      expect((await deposerPiece("app", type, "p.pdf", new Uint8Array([1, 2, 3]))).ok).toBe(true);
      expect(alerteInterne).toHaveBeenCalledTimes(1);
      const a = vi.mocked(alerteInterne).mock.calls[0]![0];
      expect(a.code).toBe("apporteur_piece_redeposee");
      expect(a.message).not.toContain("contresigner");
    },
  );
});
