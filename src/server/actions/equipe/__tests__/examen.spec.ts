/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  demander: vi.fn(),
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
}));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/equipe/examen/demander", () => ({ demanderExamen: m.demander }));

import { relancerExamenAction } from "../examen";

const ID = "11111111-1111-4111-8111-111111111111";
const form = (o: Record<string, string>): FormData => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
async function cible(p: Promise<void>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return String((e as Error).message).replace(/^REDIRECT:/, "");
  }
  return "";
}

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({ user: { id: "admin-1", role: "admin" } });
  m.demander.mockResolvedValue({ ok: true, id: "ex-1" });
});

describe("RED-4g · « Relancer l'examen »", () => {
  it("rôle refusé : rien n'est demandé", async () => {
    m.auth.mockResolvedValue({ user: { id: "u", role: "secretaire" } });
    expect(await cible(relancerExamenAction(form({ memberId: ID, retour: "/c/f" })))).toBe(
      "/c/f?examen=refus",
    );
    expect(m.demander).not.toHaveBeenCalled();
  });

  it("administrateur : examen demandé par la console, avec son identifiant", async () => {
    expect(await cible(relancerExamenAction(form({ memberId: ID, retour: "/c/f" })))).toBe(
      "/c/f?examen=lance",
    );
    expect(m.demander).toHaveBeenCalledWith({
      memberId: ID,
      declencheur: "console",
      demandePar: "admin-1",
    });
  });

  it("refus traduits : éteint, en cours, mise en forme en cours", async () => {
    for (const [motif, attendu] of [
      ["eteint", "eteint"],
      ["deja_en_cours", "en-cours"],
      ["mise_en_forme_en_cours", "mise-en-forme"],
      ["indisponible", "indisponible"],
    ] as const) {
      m.demander.mockResolvedValue({ ok: false, motif });
      expect(await cible(relancerExamenAction(form({ memberId: ID, retour: "/c/f" })))).toBe(
        `/c/f?examen=${attendu}`,
      );
    }
  });

  it("identifiant invalide : rien n'est demandé ; adresse de retour extérieure ignorée", async () => {
    expect(
      await cible(relancerExamenAction(form({ memberId: "pas-un-id", retour: "https://x.test" }))),
    ).toBe("/?examen=indisponible");
    expect(m.demander).not.toHaveBeenCalled();
  });
});
