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
  deposerPiece: vi.fn(),
  signerContrat: vi.fn(),
  sentry: vi.fn(),
}));

vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  TAILLE_MAX_PIECE: 10 * 1024 * 1024,
  deposerPiece: h.deposerPiece,
  enregistrerActivite: vi.fn(),
  enregistrerCoordonnees: vi.fn(),
  lireDossierParLien: (...a: unknown[]) => h.lireDossierParLien(...a),
}));
vi.mock("@/features/apporteurs-reseau/annuaire", () => ({ lireRegistre: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/signature", async () => {
  const regles = await import("@/features/apporteurs-reseau/signature-regles");
  return { ...regles, signerContrat: h.signerContrat };
});
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "203.0.113.9",
  getClientUserAgent: async () => null,
}));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: (...a: unknown[]) => h.hashIp(...a) }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (...a: unknown[]) => h.checkRateLimit(...a),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: h.sentry }));

import { deposerPieceAction, rechercherSirenAction, signerAction } from "./actions";

beforeEach(() => {
  h.checkRateLimit.mockReset().mockResolvedValue({ allowed: false, panne: true });
  h.hashIp.mockReset().mockReturnValue("hash");
  h.lireDossierParLien.mockReset().mockResolvedValue({ id: "d1", statut: "signe" });
  h.deposerPiece.mockReset();
  h.signerContrat.mockReset();
  h.sentry.mockReset();
});

const MESSAGE_PANNE =
  "Nous n'avons pas pu enregistrer votre demande pour le moment. Réessayez dans quelques minutes.";

/** Un dépôt qui irait jusqu'à `deposerPiece` si la limite laissait passer. */
const depot = () => {
  const f = new FormData();
  f.set("type", "vigilance");
  f.set("dateDelivrance", new Date().toISOString().slice(0, 10));
  f.set("fichier", new File(["%PDF"], "attestation.pdf", { type: "application/pdf" }));
  return f;
};

describe("limite de débit : panne du limiteur", () => {
  it("dépôt de pièce et signature refusent en cas de panne", async () => {
    const piece = await deposerPieceAction(depot());
    const signature = await signerAction(new FormData());
    const modes = h.checkRateLimit.mock.calls.map((c) => c[1].surPanne);
    expect(modes.length).toBe(2);
    expect(modes.every((m) => m === "refuser")).toBe(true);
    // L'effet : rien n'est écrit, et le message ne parle pas de « trop d'essais ».
    expect(h.deposerPiece).not.toHaveBeenCalled();
    expect(h.signerContrat).not.toHaveBeenCalled();
    expect(piece).toEqual({ ok: false, message: MESSAGE_PANNE });
    expect(signature).toEqual({ ok: false, message: MESSAGE_PANNE });
  });
  it("vrai dépassement (sans panne) : « trop d'essais », rien n'est écrit", async () => {
    h.checkRateLimit.mockResolvedValue({ allowed: false, panne: false });
    for (const r of [await deposerPieceAction(depot()), await signerAction(new FormData())]) {
      expect(r).toEqual({ ok: false, message: expect.stringContaining("Trop d'essais") });
    }
    expect(h.deposerPiece).not.toHaveBeenCalled();
    expect(h.signerContrat).not.toHaveBeenCalled();
  });
  it("témoin : limite non atteinte, les deux écritures ont bien lieu", async () => {
    h.checkRateLimit.mockResolvedValue({ allowed: true, panne: false });
    h.deposerPiece.mockResolvedValue({ ok: true });
    h.signerContrat.mockResolvedValue({ ok: true });
    expect(await deposerPieceAction(depot())).toEqual({ ok: true });
    expect(await signerAction(new FormData())).toEqual({ ok: true });
    expect(h.deposerPiece).toHaveBeenCalledTimes(1);
    expect(h.signerContrat).toHaveBeenCalledTimes(1);
  });
  it("la recherche laisse passer en cas de panne", async () => {
    await rechercherSirenAction("a", "b", "123456789");
    expect(h.checkRateLimit.mock.calls[0]![1].surPanne).toBe("laisser-passer");
  });
});

describe("sel de hachage d'IP absent", () => {
  it("journalise et alerte Sentry une seule fois par processus, sans valeur", async () => {
    h.hashIp.mockImplementation(() => {
      throw new TypeError("detail 203.0.113.9");
    });
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await rechercherSirenAction("a", "b", "123456789");
    await rechercherSirenAction("a", "b", "123456789");
    expect(err).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(err.mock.calls)).not.toContain("203.0.113.9");
    expect(h.sentry).toHaveBeenCalledTimes(1);
    expect((h.sentry.mock.calls[0]![0] as Error).message).toBe(
      "apporteur-dossier : IP non hachée (TypeError)",
    );
    expect(h.checkRateLimit.mock.calls[0]![0]).toContain("sans-ip");
    err.mockRestore();
  });
});
