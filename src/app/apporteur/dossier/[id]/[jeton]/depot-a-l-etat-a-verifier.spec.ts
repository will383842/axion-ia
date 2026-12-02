import { beforeEach, describe, expect, it, vi } from "vitest";

// Dossier signé « à vérifier » : l'apporteur ne peut redéposer QUE les pièces que la console a
// demandées (pièces à retransmettre, Kbis si le registre était muet). La liste est recalculée
// CÔTÉ SERVEUR à chaque dépôt, jamais lue dans le formulaire.
vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  lireDossierParLien: vi.fn(),
  deposerPiece: vi.fn(),
  enregistrerActivite: vi.fn(),
}));

vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  TAILLE_MAX_PIECE: 10 * 1024 * 1024,
  deposerPiece: (...a: unknown[]) => h.deposerPiece(...a),
  enregistrerActivite: (...a: unknown[]) => h.enregistrerActivite(...a),
  lireDossierParLien: (...a: unknown[]) => h.lireDossierParLien(...a),
}));
vi.mock("@/features/apporteurs-reseau/annuaire", () => ({ lireEntrepriseParSiren: vi.fn() }));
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
  // L'environnement de test ne donne pas `arrayBuffer` à un fichier passé par FormData.
  Object.defineProperty(fichier, "arrayBuffer", {
    value: async () => new Uint8Array([37, 80, 68, 70]).buffer,
  });
  const champs: Record<string, unknown> = { id: ID, jeton: JETON, type, fichier };
  return { get: (k: string) => champs[k] ?? null, getAll: () => [] } as unknown as FormData;
}

const MARQUEUR = { _registre_indisponible: "2026-11-01T10:00:00.000Z" };
const verifier = (over: Record<string, unknown> = {}) => ({
  id: ID,
  statut: "a_verifier",
  declarations: {},
  pieces: [],
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.deposerPiece.mockResolvedValue({ ok: true });
});

describe("dépôt à l'état « à vérifier »", () => {
  it("rien n'est demandé : tout type est refusé, rien n'est écrit", async () => {
    h.lireDossierParLien.mockResolvedValue(verifier());
    for (const t of ["identite", "rib", "rc_pro", "immatriculation", "vigilance"])
      expect((await deposerPieceAction(depot(t))).ok).toBe(false);
    expect(h.deposerPiece).not.toHaveBeenCalled();
  });

  it("registre muet, aucun Kbis : le Kbis est accepté, le reste non", async () => {
    h.lireDossierParLien.mockResolvedValue(verifier({ declarations: MARQUEUR }));
    expect((await deposerPieceAction(depot("immatriculation"))).ok).toBe(true);
    expect(h.deposerPiece).toHaveBeenCalledTimes(1);
    expect((await deposerPieceAction(depot("rib"))).ok).toBe(false);
    expect(h.deposerPiece).toHaveBeenCalledTimes(1);
  });

  it("registre muet et Kbis déjà déposé : le Kbis reste redéposable (règle de main)", async () => {
    h.lireDossierParLien.mockResolvedValue(
      verifier({
        declarations: MARQUEUR,
        pieces: [{ type: "immatriculation", statut: "deposee" }],
      }),
    );
    expect((await deposerPieceAction(depot("immatriculation"))).ok).toBe(true);
    expect(h.deposerPiece).toHaveBeenCalledTimes(1);
  });

  it("le drapeau registreIndisponible de la lecture suffit", async () => {
    h.lireDossierParLien.mockResolvedValue(verifier({ registreIndisponible: true }));
    expect((await deposerPieceAction(depot("immatriculation"))).ok).toBe(true);
  });

  it("identité à retransmettre : acceptée ; un RIB conforme ne l'est pas", async () => {
    h.lireDossierParLien.mockResolvedValue(
      verifier({
        pieces: [
          { type: "identite", statut: "a_retransmettre", motif: "illisible" },
          { type: "rib", statut: "conforme", motif: null },
        ],
      }),
    );
    expect((await deposerPieceAction(depot("identite"))).ok).toBe(true);
    expect(h.deposerPiece).toHaveBeenCalledWith(
      ID,
      "identite",
      "piece.pdf",
      expect.anything(),
      null,
    );
    expect((await deposerPieceAction(depot("rib"))).ok).toBe(false);
  });
});
