/** « Recevoir un nouveau lien » : jeton d'abord, quotas, destinataire = fiche, rien d'autre. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  etat: vi.fn(),
  limite: vi.fn(),
  fiche: vi.fn(),
  renouveler: vi.fn(),
  sentry: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: (...a: unknown[]) => h.etat(...a),
}));
vi.mock("@/features/apporteurs-reseau/renouvellement-lien", () => ({
  renouvelerLienExpire: (...a: unknown[]) => h.renouveler(...a),
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({
  signalerErreurReseau: (...a: unknown[]) => h.sentry(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { apporteurReseau: { findUnique: (...a: unknown[]) => h.fiche(...a) } },
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: (...a: unknown[]) => h.limite(...a) }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.7" }));

import { demanderNouveauLien } from "./actions-lien-expire";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const demande = (extra: Record<string, string> = {}) => {
  const f = new FormData();
  f.set("id", ID);
  f.set("jeton", "j".repeat(43));
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return demanderNouveauLien(undefined, f);
};

beforeEach(() => {
  vi.clearAllMocks();
  h.etat.mockResolvedValue("expire");
  h.limite.mockResolvedValue({ allowed: true });
  h.fiche.mockResolvedValue({ versionLien: 4 });
  h.renouveler.mockResolvedValue("envoye");
});

describe("demanderNouveauLien", () => {
  it("jeton falsifié : ni quota par dossier, ni envoi", async () => {
    h.etat.mockResolvedValue("invalide");
    const r = await demande();
    expect(r.envoye).toBe(false);
    expect(h.renouveler).not.toHaveBeenCalled();
    expect(h.limite.mock.calls.map((c) => c[0])).toEqual(["apporteur:lien-expire:ip:203.0.113.7"]);
  });
  it("lien non expiré : aucun envoi", async () => {
    h.etat.mockResolvedValue({ ok: true, statut: "dossier_en_cours", versionLien: 4 });
    expect((await demande()).envoye).toBe(false);
    expect(h.renouveler).not.toHaveBeenCalled();
  });
  it("lien expiré : renouvelle avec la version vue, ignore tout champ « email » du formulaire", async () => {
    const r = await demande({ email: "pirate@exemple.fr" });
    expect(r.envoye).toBe(true);
    expect(h.renouveler).toHaveBeenCalledTimes(1);
    expect(h.renouveler).toHaveBeenCalledWith(ID, 4);
    expect(JSON.stringify(r)).not.toMatch(/pirate|@/);
  });
  it("quotas : 1 / 10 min et 3 / jour par dossier", async () => {
    await demande();
    expect(h.limite).toHaveBeenCalledWith(`apporteur:lien-expire:10min:${ID}`, {
      limit: 1,
      windowSec: 600,
      surPanne: "refuser",
    });
    expect(h.limite).toHaveBeenCalledWith(`apporteur:lien-expire:jour:${ID}`, {
      limit: 3,
      windowSec: 86_400,
      surPanne: "refuser",
    });
  });
  it("deuxième demande dans les 10 min, ou 4e du jour : refusée", async () => {
    h.limite.mockImplementation(async (cle: string) => ({ allowed: !cle.includes(":10min:") }));
    expect((await demande()).message).toMatch(/vient déjà de vous être envoyé/);
    h.limite.mockImplementation(async (cle: string) => ({ allowed: !cle.includes(":jour:") }));
    expect((await demande()).message).toMatch(/vient déjà de vous être envoyé/);
    expect(h.renouveler).not.toHaveBeenCalled();
  });
  it("panne du limiteur : refusée (le limiteur répond « refusé » sur panne)", async () => {
    h.limite.mockResolvedValue({ allowed: false });
    expect((await demande()).envoye).toBe(false);
    expect(h.renouveler).not.toHaveBeenCalled();
  });
  it("erreur : message neutre, signalée sans donnée personnelle", async () => {
    h.renouveler.mockRejectedValue(new Error("boom"));
    const r = await demande();
    expect(r.envoye).toBe(false);
    expect(h.sentry).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(h.sentry.mock.calls[0]?.slice(0, 1))).not.toContain(ID);
  });
});
