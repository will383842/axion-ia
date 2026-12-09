import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  findUnique: vi.fn(),
  count: vi.fn(),
  create: vi.fn(),
  logCreate: vi.fn(),
  retrait: vi.fn(),
  retirer: vi.fn(),
  envoyer: vi.fn(),
  origine: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const tx = {
    apporteurAppel: { create: (...a: unknown[]) => h.create(...a) },
    activityLog: { create: (...a: unknown[]) => h.logCreate(...a) },
  };
  return {
    prisma: {
      apporteurReseau: { findUnique: (...a: unknown[]) => h.findUnique(...a) },
      apporteurAppel: { count: (...a: unknown[]) => h.count(...a) },
      $transaction: async (f: (t: typeof tx) => unknown) => f(tx),
    },
  };
});
vi.mock("@/lib/pii-crypto", () => ({ encryptPii: (s: string) => `enc:${s}` }));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({
  MOTIF_MIN: 3,
  MOTIF_MAX: 500,
  retraitDe: (...a: unknown[]) => h.retrait(...a),
  retirerDuReseau: (...a: unknown[]) => h.retirer(...a),
}));
vi.mock("@/features/apporteurs-reseau/verification", () => ({
  envoyerLien: (...a: unknown[]) => h.envoyer(...a),
}));
vi.mock("@/features/apporteurs-reseau/expiration-lien", () => ({
  origineEnBase: (...a: unknown[]) => h.origine(...a),
  dernierJourDuLien: (d: Date) => new Date(d.getTime() + 29 * 86_400_000),
}));

import { noterAppel } from "../appels-relance";

const ID = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-12-11T10:00:00Z");
const AUTEUR = { adminId: "adm-1", nom: "Will" };
const base = {
  apporteurId: ID,
  joint: true,
  notes: "Il a un RDV banque",
  decision: "rappeler",
  revoirLe: "2026-12-14",
};

beforeEach(() => {
  vi.clearAllMocks();
  h.findUnique.mockResolvedValue({
    id: ID,
    statut: "dossier_en_cours",
    signeParApporteurAt: null,
    submissionId: null,
  });
  h.count.mockResolvedValue(0);
  h.retrait.mockResolvedValue(null);
  h.create.mockResolvedValue({ id: "ap-1" });
  h.retirer.mockResolvedValue({ ok: true, message: "ok" });
  h.envoyer.mockResolvedValue({ ok: true, message: "ok" });
  h.origine.mockResolvedValue(null);
});

describe("noter un appel", () => {
  it("rappeler : enregistre, notes chiffrées, rien de personnel dans le journal", async () => {
    const r = await noterAppel(base, AUTEUR, NOW);
    expect(r.ok).toBe(true);
    const data = h.create.mock.calls[0]![0].data;
    expect(data.notes).toBe("enc:Il a un RDV banque");
    const log = JSON.stringify(h.logCreate.mock.calls[0]![0]);
    expect(log).not.toContain("RDV banque");
    expect(log).not.toContain("Will");
    expect(h.logCreate.mock.calls[0]![0].data.action).toBe("apporteur.appel_note");
    expect(h.retirer).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("le 2e appel tranche : rappeler refusé", async () => {
    h.count.mockResolvedValue(1);
    const r = await noterAppel(base, AUTEUR, NOW);
    expect(r).toEqual({
      ok: false,
      message: "Deuxième appel : décision définitive (Il signe ou Clore).",
    });
    expect(h.create).not.toHaveBeenCalled();
  });

  it("date de rappel : demain à J+60 seulement, obligatoire hors clore", async () => {
    expect((await noterAppel({ ...base, revoirLe: "2026-12-11" }, AUTEUR, NOW)).ok).toBe(false);
    expect((await noterAppel({ ...base, revoirLe: "2027-03-01" }, AUTEUR, NOW)).ok).toBe(false);
    expect((await noterAppel({ ...base, revoirLe: undefined }, AUTEUR, NOW)).ok).toBe(false);
    expect(h.create).not.toHaveBeenCalled();
  });

  it("clore : motif obligatoire, puis retirerDuReseau, jamais d'envoi", async () => {
    expect(
      (await noterAppel({ ...base, decision: "clore", revoirLe: undefined }, AUTEUR, NOW)).ok,
    ).toBe(false);
    const r = await noterAppel(
      { ...base, decision: "clore", revoirLe: undefined, motif: "Ne souhaite pas" },
      AUTEUR,
      NOW,
    );
    expect(r.ok).toBe(true);
    expect(h.retirer).toHaveBeenCalledWith(ID, "adm-1", "Ne souhaite pas");
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(h.create.mock.calls[0]![0].data.revoirLe).toBeNull();
  });

  it("clore : le classement échoue → message qui le dit", async () => {
    h.retirer.mockResolvedValue({ ok: false, message: "Contrat en cours" });
    const r = await noterAppel(
      { ...base, decision: "clore", revoirLe: undefined, motif: "abc" },
      AUTEUR,
      NOW,
    );
    expect(r).toEqual({
      ok: false,
      message: "Appel noté, mais le classement a échoué : Contrat en cours",
    });
  });

  it("il va signer + renvoyer le lien : envoyerLien confirmé, clé d'envoi fixe", async () => {
    const r = await noterAppel(
      { ...base, decision: "va_signer", renvoyerLien: true, revoirLe: "2026-12-18" },
      AUTEUR,
      NOW,
    );
    expect(r.ok).toBe(true);
    expect(h.envoyer).toHaveBeenCalledWith(
      ID,
      null,
      undefined,
      true,
      "apporteur-appel-renvoi-ap-1",
    );
  });

  it("il va signer sans renvoi, lien qui expire avant la date : le dit", async () => {
    h.origine.mockResolvedValue(new Date("2026-11-20T10:00:00Z")); // dernier jour : 19/12
    const r = await noterAppel(
      { ...base, decision: "va_signer", revoirLe: "2026-12-20" },
      AUTEUR,
      NOW,
    );
    expect(r).toEqual({ ok: true, message: "Appel noté. Le lien expire le 19/12 : renvoyez-le." });
  });

  it("refuse un dossier signé, classé ou introuvable", async () => {
    h.findUnique.mockResolvedValue({
      id: ID,
      statut: "a_verifier",
      signeParApporteurAt: NOW,
      submissionId: null,
    });
    expect((await noterAppel(base, AUTEUR, NOW)).ok).toBe(false);
    h.findUnique.mockResolvedValue({
      id: ID,
      statut: "dossier_en_cours",
      signeParApporteurAt: null,
      submissionId: null,
    });
    h.retrait.mockResolvedValue(new Date());
    expect((await noterAppel(base, AUTEUR, NOW)).ok).toBe(false);
    h.findUnique.mockResolvedValue(null);
    expect((await noterAppel(base, AUTEUR, NOW)).ok).toBe(false);
    expect(h.create).not.toHaveBeenCalled();
  });
});
