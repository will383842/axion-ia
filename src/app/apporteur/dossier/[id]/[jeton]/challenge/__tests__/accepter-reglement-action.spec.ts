// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  refus: null as string | null,
  dossier: null as Record<string, unknown> | null,
  accepter: vi.fn(async (): Promise<{ ok: boolean; code?: string }> => ({ ok: true })),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
  redirect: (u: string) => {
    throw new Error(`REDIR ${u}`);
  },
}));
vi.mock("@/features/apporteurs-reseau/emprunt/garde-acte", () => ({
  refusActeEnEmprunt: async () => h.refus,
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async () => h.dossier,
}));
vi.mock("@/features/apporteurs-reseau/acceptation-reglement", () => ({
  accepterReglement: h.accepter,
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.1" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "h" }));

import { accepterReglementAction } from "../actions";

const ID = "a1000000-0000-4000-8000-000000000001";
const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const fd = () => {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    id: ID,
    jeton: "j",
    challengeId: CH,
    accepte: "oui",
    empreinte: "e1",
  }))
    f.set(k, v);
  return f;
};

describe("accepter le règlement : gardes de l'action", () => {
  beforeEach(() => {
    vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    h.refus = null;
    h.dossier = { id: ID, statut: "signe", restreint: false };
    h.accepter.mockClear();
  });

  it("témoin : un apporteur signé accepte", async () => {
    await expect(accepterReglementAction(fd())).rejects.toThrow("REDIR");
    expect(h.accepter).toHaveBeenCalledTimes(1);
  });

  it("l'empreinte de la page lue suit, et un règlement changé le dit", async () => {
    await expect(accepterReglementAction(fd())).rejects.toThrow("REDIR");
    expect(h.accepter).toHaveBeenCalledWith(expect.objectContaining({ empreinte: "e1" }));
    h.accepter.mockResolvedValueOnce({ ok: false, code: "change" });
    await expect(accepterReglementAction(fd())).rejects.toThrow("?refus=change");
  });

  it("« Voir en tant que » : refusé, rien n'est écrit", async () => {
    h.refus = "refus";
    await expect(accepterReglementAction(fd())).rejects.toThrow("?refus=emprunt");
    expect(h.accepter).not.toHaveBeenCalled();
  });

  it.each([
    ["dossier restreint", { id: ID, statut: "signe", restreint: true }],
    ["dossier non signé", { id: ID, statut: "dossier_en_cours", restreint: false }],
    ["lien invalide", null],
  ])("%s : 404, rien n'est écrit", async (_n, dossier) => {
    h.dossier = dossier;
    await expect(accepterReglementAction(fd())).rejects.toThrow("404");
    expect(h.accepter).not.toHaveBeenCalled();
  });
});
