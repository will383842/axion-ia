/**
 * Enquête entreprise : un envoi perdu contre un envoi simultané doit lire « déjà renseignée »,
 * pas « ce lien n'est pas valide » (recette des pages à lien personnel, défaut 1).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ findUnique: vi.fn(), soumettre: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: { questionnaire: { findUnique: h.findUnique } } }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
vi.mock("@/server/qualiopi/satisfaction/satisfaction-service", () => ({
  soumettreReponses: h.soumettre,
}));

import { soumettreEnqueteEntrepriseAction } from "./enquete-public";

const LIBRE = { type: "satisfaction_entreprise", reponduAt: null };
const envoyer = () => soumettreEnqueteEntrepriseAction({ token: "jeton", noteGlobale: 4 });

beforeEach(() => vi.resetAllMocks());

// `resetAllMocks` efface aussi le débit : on le repose à chaque test.
beforeEach(async () => {
  const { checkRateLimit } = await import("@/lib/rate-limit");
  vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true } as never);
});

describe("enquête entreprise envoyée deux fois en même temps", () => {
  it("🔴 l'envoi arrivé second reçoit le refus « déjà renseignée » existant", async () => {
    h.findUnique
      .mockResolvedValueOnce(LIBRE)
      .mockResolvedValueOnce({ ...LIBRE, reponduAt: new Date() });
    h.soumettre.mockResolvedValue(null);

    expect(await envoyer()).toEqual({ error: "Cette enquête a déjà été renseignée, merci\u00a0!" });
  });

  it("un lien remplacé entre-temps reste « pas valide »", async () => {
    h.findUnique.mockResolvedValueOnce(LIBRE).mockResolvedValueOnce(null);
    h.soumettre.mockResolvedValue(null);

    expect(await envoyer()).toEqual({ error: "Ce lien n'est pas valide." });
  });

  it("l'envoi enregistré rend toujours un succès", async () => {
    h.findUnique.mockResolvedValue(LIBRE);
    h.soumettre.mockResolvedValue({ id: "q-1" });

    expect(await envoyer()).toEqual({ data: { ok: true } });
  });
});
