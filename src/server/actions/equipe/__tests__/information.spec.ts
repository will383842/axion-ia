/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({ exiger: vi.fn(), ecrire: vi.fn(), redirect: vi.fn() }));
vi.mock("@/server/equipe-garde", () => ({ exigerAdministrateur: m.exiger }));
vi.mock("@/server/equipe/demandes/reglages", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/demandes/reglages")>()),
  ecrireInformation: m.ecrire,
}));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    m.redirect(u);
    throw new Error("NEXT_REDIRECT");
  },
}));

import { basculerInformationAction } from "../information";

const ID = "11111111-1111-4111-8111-111111111111";
const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ id: ID, locale: "fr", adminPrefix: "gestion", ...o }))
    fd.set(k, v);
  return fd;
};

beforeEach(() => {
  vi.clearAllMocks();
  m.exiger.mockResolvedValue({ userId: "admin-1", role: "admin" });
});

describe("basculerInformationAction", () => {
  it("refuse un non-administrateur sans rien écrire", async () => {
    m.exiger.mockRejectedValue(new Error("forbidden"));
    await expect(
      basculerInformationAction(form({ etat: "pause", motif: "fin_de_contrat" })),
    ).rejects.toThrow("forbidden");
    expect(m.ecrire).not.toHaveBeenCalled();
  });
  it("pause sans motif : refus, rien d'écrit", async () => {
    await expect(basculerInformationAction(form({ etat: "pause" }))).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    expect(m.ecrire).not.toHaveBeenCalled();
    expect(m.redirect).toHaveBeenCalledWith(`/fr/gestion/collaborateurs/${ID}?information=refus`);
  });
  it("motif hors liste : refus", async () => {
    await expect(
      basculerInformationAction(form({ etat: "pause", motif: "libre" })),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(m.ecrire).not.toHaveBeenCalled();
  });
  it("pause avec motif fermé : écrite par l'administrateur", async () => {
    await expect(
      basculerInformationAction(form({ etat: "pause", motif: "fin_de_contrat" })),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(m.ecrire).toHaveBeenCalledWith(ID, "pause", "fin_de_contrat", "admin-1");
    expect(m.redirect).toHaveBeenCalledWith(`/fr/gestion/collaborateurs/${ID}?information=ok`);
  });
  it("reprise", async () => {
    await expect(basculerInformationAction(form({ etat: "reprise" }))).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    expect(m.ecrire).toHaveBeenCalledWith(ID, "active", null, "admin-1");
  });
  it("préfixe suspect refusé", async () => {
    await expect(
      basculerInformationAction(form({ etat: "reprise", adminPrefix: "//evil.com" })),
    ).rejects.toThrow("préfixe");
  });
});
