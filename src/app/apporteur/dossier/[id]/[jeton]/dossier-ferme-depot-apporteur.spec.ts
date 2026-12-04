// Dossier fermé (Williams, 04/12/2026), côté ESPACE APPORTEUR : refus serveur, avant tout dépôt.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({ lireDossierParLien: vi.fn(), deposerPiece: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  TAILLE_MAX_PIECE: 10 * 1024 * 1024,
  deposerPiece: (...a: unknown[]) => h.deposerPiece(...a),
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
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { deposerPieceAction } from "./actions";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";

function depot(type: string): FormData {
  const fichier = new File([new Uint8Array([37, 80, 68, 70])], "piece.pdf", {
    type: "application/pdf",
  });
  Object.defineProperty(fichier, "arrayBuffer", {
    value: async () => new Uint8Array([37, 80, 68, 70]).buffer,
  });
  const champs: Record<string, unknown> = {
    id: ID,
    jeton: JETON,
    type,
    fichier,
    dateDelivrance: new Date().toISOString().slice(0, 10),
  };
  return { get: (k: string) => champs[k] ?? null, getAll: () => [] } as unknown as FormData;
}

beforeEach(() => {
  vi.clearAllMocks();
  h.deposerPiece.mockResolvedValue({ ok: true });
});

describe("dépôt apporteur sur dossier fermé", () => {
  it.each(["identite", "rib", "rc_pro", "vigilance", "immatriculation"])(
    "dossier refusé, pièce %s : refus, rien n'est déposé",
    async (type) => {
      // Même en « restreint » (argent en jeu), un dossier refusé n'accepte rien.
      h.lireDossierParLien.mockResolvedValue({
        id: ID,
        statut: "refuse",
        restreint: true,
        pieces: [],
      });
      const r = await deposerPieceAction(depot(type));
      expect(r).toEqual({
        ok: false,
        message: "Ce dossier est fermé : on ne peut plus y ajouter de pièce.",
      });
      expect(h.deposerPiece).not.toHaveBeenCalled();
    },
  );

  it.each(["identite", "rib", "rc_pro", "immatriculation"])(
    "dossier résilié, pièce %s : refus, rien n'est déposé",
    async (type) => {
      h.lireDossierParLien.mockResolvedValue({
        id: ID,
        statut: "resilie",
        restreint: true,
        pieces: [],
      });
      const r = await deposerPieceAction(depot(type));
      expect(r.ok).toBe(false);
      expect(r.ok === false && r.message).toContain("attestation de vigilance URSSAF");
      expect(h.deposerPiece).not.toHaveBeenCalled();
    },
  );

  it("dossier résilié, attestation de vigilance : acceptée", async () => {
    h.lireDossierParLien.mockResolvedValue({
      id: ID,
      statut: "resilie",
      restreint: true,
      pieces: [],
    });
    expect((await deposerPieceAction(depot("vigilance"))).ok).toBe(true);
    expect(h.deposerPiece).toHaveBeenCalledTimes(1);
  });
});
