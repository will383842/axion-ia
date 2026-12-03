// La photo n'est jamais jugée ni redemandée à l'apporteur (chantier 39, suites).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findMany: vi.fn(),
  transaction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    pieceApporteur: { findUnique: m.findUnique, findMany: m.findMany },
    $transaction: m.transaction,
  },
}));

import { jugerPiece, piecesARetransmettre } from "../verification";

beforeEach(() => vi.clearAllMocks());

describe("la photo n'est pas jugée", () => {
  it("jugerPiece refuse une pièce de type photo, sans écriture", async () => {
    m.findUnique.mockResolvedValue({ id: "p", type: "photo", purgeeAt: null });
    const r = await jugerPiece("p", "conforme", null);
    expect(r.ok).toBe(false);
    expect(m.transaction).not.toHaveBeenCalled();
  });

  it("piecesARetransmettre n'inclut jamais la photo", async () => {
    m.findMany.mockResolvedValue([
      { type: "photo", motif: "illisible" },
      { type: "rib", motif: "illisible" },
    ]);
    const l = await piecesARetransmettre("app");
    expect(l).toHaveLength(1);
    expect(l[0]).toMatch(/^RIB/i);
    const where = m.findMany.mock.calls[0]![0].where;
    expect(JSON.stringify(where)).not.toContain("photo");
  });
});
