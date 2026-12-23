import { beforeEach, describe, expect, it, vi } from "vitest";

// L'e-mail « pièces à renvoyer » est modifiable en console : mot personnel et texte réécrit
// passent par les actions, bornés et filtrés, et l'envoi utilise exactement ce que l'aperçu montre.
vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  apercu: vi.fn(),
  envoyer: vi.fn(),
}));

vi.mock("../verification", () => ({
  apercuDemandePieces: (...a: unknown[]) => h.apercu(...a),
  envoyerDemandePieces: (...a: unknown[]) => h.envoyer(...a),
}));
vi.mock("@/server/auth/habilitations", () => ({ peutEngager: () => true }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u", role: "admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { apercuDemandePiecesAction, envoyerDemandePiecesAction } from "../actions-apporteurs";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

beforeEach(() => {
  vi.clearAllMocks();
  h.apercu.mockResolvedValue({ ok: true, email: {}, dejaEnvoyeLe: null, pieces: [] });
  h.envoyer.mockResolvedValue({ ok: true, message: "ok" });
});

describe("demande de pièces : texte et mot personnel", () => {
  it("l'aperçu transmet le mot et le texte réécrit", async () => {
    await apercuDemandePiecesAction({ apporteurId: ID, note: "Merci !", texte: "Bonjour, voici." });
    expect(h.apercu).toHaveBeenCalledWith(ID, "Merci !", "Bonjour, voici.");
  });

  it("l'envoi transmet exactement le même mot et le même texte", async () => {
    await envoyerDemandePiecesAction({
      apporteurId: ID,
      confirmerRenvoi: true,
      note: "Merci !",
      texte: "Bonjour, voici.",
    });
    expect(h.envoyer).toHaveBeenCalledWith(ID, true, "Merci !", "Bonjour, voici.");
  });

  it("le mot est borné", async () => {
    await envoyerDemandePiecesAction({ apporteurId: ID, note: "x".repeat(5000) });
    expect(h.envoyer.mock.calls[0]![2]).toHaveLength(2000);
  });

  it("un texte trop long est refusé, rien ne part", async () => {
    const r = await envoyerDemandePiecesAction({ apporteurId: ID, texte: "x".repeat(100_000) });
    expect(r.ok).toBe(false);
    expect(h.envoyer).not.toHaveBeenCalled();
    const a = await apercuDemandePiecesAction({ apporteurId: ID, texte: "x".repeat(100_000) });
    expect(a.ok).toBe(false);
    expect(h.apercu).not.toHaveBeenCalled();
  });
});
