// @vitest-environment node
// jugerPieceAction : une photo est refusée, sans jugement ni redemande (cas refusé).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const m = vi.hoisted(() => ({
  auth: vi.fn(),
  piece: vi.fn(),
  juger: vi.fn(),
  engager: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { pieceApporteur: { findFirst: m.piece } },
}));
vi.mock("../verification", () => ({ jugerPiece: m.juger }));
vi.mock("@/server/auth/habilitations", () => ({
  peutEngager: m.engager,
  peutOuvrirDossierApporteur: vi.fn(),
}));

import { jugerPieceAction } from "../actions-apporteurs";

const ADMIN = "11111111-1111-4111-8111-111111111111";
const APP = "33333333-3333-4333-8333-333333333333";
const PIECE = "55555555-5555-4555-8555-555555555555";

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({ user: { id: ADMIN, role: "admin" } });
  m.engager.mockReturnValue(true);
  m.juger.mockResolvedValue({ ok: true, message: "ok" });
});

describe("jugerPieceAction et la photo", () => {
  it("refuse une photo : message clair, aucun jugement", async () => {
    m.piece.mockResolvedValue({ id: PIECE, type: "photo" });
    const r = await jugerPieceAction({
      apporteurId: APP,
      pieceId: PIECE,
      verdict: "a_retransmettre",
      motif: null,
    });
    expect(r).toEqual({ ok: false, message: "Une photo ne se vérifie pas." });
    expect(m.juger).not.toHaveBeenCalled();
  });

  it("juge une autre pièce (témoin)", async () => {
    m.piece.mockResolvedValue({ id: PIECE, type: "rib" });
    const r = await jugerPieceAction({
      apporteurId: APP,
      pieceId: PIECE,
      verdict: "a_retransmettre",
      motif: null,
    });
    expect(m.juger).toHaveBeenCalledTimes(1);
    expect(r.ok).toBe(true);
  });
});
