import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  findFirst: vi.fn(),
  empreinte: vi.fn(),
  sollicitable: vi.fn(),
  redirect: vi.fn((c: string) => {
    throw new Error(`TEMPORAIRE ${c}`);
  }),
  permanentRedirect: vi.fn((c: string) => {
    throw new Error(`PERMANENT ${c}`);
  }),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: { findFirst: m.findFirst } } }));
vi.mock("../redirections", () => ({ estSlugRedirige: m.empreinte }));
vi.mock("@/server/reviews/collaborateur-actif", () => ({
  collaborateurSollicitable: m.sollicitable,
}));
vi.mock("next/navigation", () => ({
  redirect: m.redirect,
  permanentRedirect: m.permanentRedirect,
}));

import { allerAuRepli, ficheApporteurSollicitable } from "../repli-fiche";
import { CIBLE_REPLI } from "../repli-fiche-regles";

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  m.empreinte.mockResolvedValue(false);
});

describe("ficheApporteurSollicitable", () => {
  it("pas d'apporteur (formateur, auteur) → vrai, sans lecture", async () => {
    expect(await ficheApporteurSollicitable(null)).toBe(true);
    expect(m.sollicitable).not.toHaveBeenCalled();
  });

  it("suit la règle existante", async () => {
    m.sollicitable.mockResolvedValue(false);
    expect(await ficheApporteurSollicitable("a1")).toBe(false);
    m.sollicitable.mockResolvedValue(true);
    expect(await ficheApporteurSollicitable("a1")).toBe(true);
  });

  it("erreur de lecture → vrai (la page reste servie)", async () => {
    m.sollicitable.mockRejectedValue(new Error("x"));
    expect(await ficheApporteurSollicitable("a1")).toBe(true);
  });
});

describe("allerAuRepli", () => {
  it("toujours 307, jamais 308, sans aucune lecture de la base", () => {
    expect(() => allerAuRepli()).toThrow(`TEMPORAIRE ${CIBLE_REPLI}`);
    expect(m.permanentRedirect).not.toHaveBeenCalled();
    expect(m.findFirst).not.toHaveBeenCalled();
    expect(m.empreinte).not.toHaveBeenCalled();
  });
});
