import { beforeEach, describe, expect, it, vi } from "vitest";

// Chantier « e-mails Kbis » (PR 2) : le Kbis se dépose seulement quand le registre est resté
// muet (marqueur), en cours de dossier comme en attente de contresignature.
vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  lireDossierParLien: vi.fn(),
  deposerPiece: vi.fn(),
  checkRateLimit: vi.fn(),
  capture: vi.fn(),
}));

vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  TAILLE_MAX_PIECE: 10 * 1024 * 1024,
  deposerPiece: (...a: unknown[]) => h.deposerPiece(...a),
  enregistrerActivite: vi.fn(),
  enregistrerCoordonnees: vi.fn(),
  lireDossierParLien: (...a: unknown[]) => h.lireDossierParLien(...a),
}));
vi.mock("@/features/apporteurs-reseau/annuaire", () => ({
  lireEntrepriseParSiren: vi.fn(),
  lireRegistre: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/signature", async () => {
  const regles = await import("@/features/apporteurs-reseau/signature-regles");
  return { ...regles, signerContrat: vi.fn() };
});
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "203.0.113.9",
  getClientUserAgent: async () => null,
}));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash" }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (...a: unknown[]) => h.checkRateLimit(...a),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: (...a: unknown[]) => h.capture(...a) }));

import { deposerPieceAction } from "./actions";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";
const MARQUEUR = { _registre_indisponible: "2026-12-01T10:00:00.000Z" };

function formulaire(type = "immatriculation"): FormData {
  const fd = new FormData();
  fd.set("id", ID);
  fd.set("jeton", JETON);
  fd.set("type", type);
  const fichier = new File(["%PDF-1.4"], "kbis-secret.pdf", { type: "application/pdf" });
  // jsdom ne fournit pas `File.arrayBuffer`.
  Object.defineProperty(fichier, "arrayBuffer", {
    value: async () => new TextEncoder().encode("%PDF-1.4").buffer,
  });
  fd.set("fichier", fichier);
  return fd;
}

function dossier(statut: string, declarations: Record<string, string>) {
  return { id: ID, statut, declarations, ibanSaisi: false, pieces: [] };
}

beforeEach(() => {
  vi.clearAllMocks();
  h.checkRateLimit.mockResolvedValue({ allowed: true });
  h.deposerPiece.mockResolvedValue({ ok: true });
});

describe("dépôt du Kbis", () => {
  it.each(["dossier_en_cours", "a_completer", "a_verifier"])(
    "accepté à l'état %s quand le marqueur est posé",
    async (statut) => {
      h.lireDossierParLien.mockResolvedValue(dossier(statut, MARQUEUR));
      const r = await deposerPieceAction(formulaire());
      expect(r.ok).toBe(true);
      expect(h.deposerPiece).toHaveBeenCalledTimes(1);
      expect(h.deposerPiece.mock.calls[0]![1]).toBe("immatriculation");
    },
  );

  it.each(["dossier_en_cours", "a_completer", "a_verifier"])(
    "refusé à l'état %s sans marqueur : rien n'est écrit",
    async (statut) => {
      h.lireDossierParLien.mockResolvedValue(dossier(statut, {}));
      await deposerPieceAction(formulaire());
      expect(h.deposerPiece).not.toHaveBeenCalled();
    },
  );

  it("à l'état a_verifier avec marqueur, seules les autres pièces restent refusées", async () => {
    h.lireDossierParLien.mockResolvedValue(dossier("a_verifier", MARQUEUR));
    await deposerPieceAction(formulaire("identite"));
    expect(h.deposerPiece).not.toHaveBeenCalled();
  });

  it("une panne d'enregistrement n'envoie à Sentry ni jeton, ni nom de fichier", async () => {
    h.lireDossierParLien.mockResolvedValue(dossier("a_verifier", MARQUEUR));
    h.deposerPiece.mockRejectedValue(new Error("boom"));
    const r = await deposerPieceAction(formulaire());
    expect(r.ok).toBe(false);
    const vu = JSON.stringify(h.capture.mock.calls);
    expect(vu).not.toContain(JETON);
    expect(vu).not.toContain("kbis-secret");
  });

  it("une erreur qui CITE le jeton et le nom du fichier n'atteint ni Sentry ni les journaux", async () => {
    h.lireDossierParLien.mockResolvedValue(dossier("a_verifier", MARQUEUR));
    const err = new Error(`upload kbis-secret.pdf échoué pour /apporteur/dossier/${ID}/${JETON}`);
    err.stack = `Error: kbis-secret.pdf ${JETON}\n    at x`;
    h.deposerPiece.mockRejectedValue(err);
    const journaux = ["log", "error", "warn", "info"].map((m) =>
      vi.spyOn(console, m as "log").mockImplementation(() => undefined),
    );
    const r = await deposerPieceAction(formulaire());
    expect(r.ok).toBe(false);
    expect(h.capture).toHaveBeenCalledTimes(1);
    const vu =
      JSON.stringify(h.capture.mock.calls) + JSON.stringify(journaux.map((j) => j.mock.calls));
    expect(vu).not.toContain("kbis-secret");
    expect(vu).not.toContain(JETON);
    expect(vu).not.toContain(ID);
    // Message neutre rendu à l'apporteur : ni clé ni jeton non plus.
    expect(JSON.stringify(r)).not.toContain("kbis-secret");
    expect(JSON.stringify(r)).not.toContain(JETON);
    journaux.forEach((j) => j.mockRestore());
  });
});
