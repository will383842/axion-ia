/**
 * @vitest-environment node
 *
 * Durcissement : limite de débit qui refuse en cas de panne pour les écritures, et journal
 * unique quand le sel de hachage d'IP est absent.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
  hashIp: vi.fn(),
  lireDossierParLien: vi.fn(),
}));

vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  TAILLE_MAX_PIECE: 10 * 1024 * 1024,
  deposerPiece: vi.fn(),
  enregistrerActivite: vi.fn(),
  enregistrerCoordonnees: vi.fn(),
  lireDossierParLien: (...a: unknown[]) => h.lireDossierParLien(...a),
}));
vi.mock("@/features/apporteurs-reseau/annuaire", () => ({ lireRegistre: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/signature", async () => {
  const regles = await import("@/features/apporteurs-reseau/signature-regles");
  return { ...regles, signerContrat: vi.fn() };
});
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "203.0.113.9",
  getClientUserAgent: async () => null,
}));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: (...a: unknown[]) => h.hashIp(...a) }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (...a: unknown[]) => h.checkRateLimit(...a),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { deposerPieceAction, rechercherSirenAction, signerAction } from "./actions";

beforeEach(() => {
  h.checkRateLimit.mockReset().mockResolvedValue({ allowed: false });
  h.hashIp.mockReset().mockReturnValue("hash");
  h.lireDossierParLien.mockReset().mockResolvedValue(null);
});

describe("limite de débit : panne du limiteur", () => {
  it("dépôt de pièce et signature refusent en cas de panne", async () => {
    await deposerPieceAction(new FormData()).catch(() => undefined);
    await signerAction(new FormData()).catch(() => undefined);
    const modes = h.checkRateLimit.mock.calls.map((c) => c[1].surPanne);
    expect(modes.length).toBeGreaterThan(0);
    expect(modes.every((m) => m === "refuser")).toBe(true);
  });
  it("la recherche laisse passer en cas de panne", async () => {
    await rechercherSirenAction("a", "b", "123456789");
    expect(h.checkRateLimit.mock.calls[0]![1].surPanne).toBe("laisser-passer");
  });
});

describe("sel de hachage d'IP absent", () => {
  it("journalise une seule fois par processus, sans valeur", async () => {
    h.hashIp.mockImplementation(() => {
      throw new Error("IP_HASH_SALT manquant");
    });
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await rechercherSirenAction("a", "b", "123456789");
    await rechercherSirenAction("a", "b", "123456789");
    expect(err).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(err.mock.calls)).not.toContain("203.0.113.9");
    expect(h.checkRateLimit.mock.calls[0]![0]).toContain("sans-ip");
    err.mockRestore();
  });
});
