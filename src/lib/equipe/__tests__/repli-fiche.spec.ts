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

import { allerAuRepli, ficheApporteurSollicitable, lireNatureRepli } from "../repli-fiche";
import { CIBLE_REPLI } from "../repli-fiche-regles";

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  m.empreinte.mockResolvedValue(false);
});

describe("lireNatureRepli", () => {
  it("lit aussi l'ancienne adresse (previousSlugs) : même nature que l'adresse actuelle", async () => {
    m.findFirst.mockResolvedValue({
      status: "retire",
      withdrawnBy: "fin_contrat",
      erasureRequestedAt: null,
    });
    expect(await lireNatureRepli("ancienne-adresse")).toBe("definitif");
    expect(m.findFirst.mock.calls[0]![0].where).toEqual({
      OR: [{ slug: "ancienne-adresse" }, { previousSlugs: { has: "ancienne-adresse" } }],
    });
  });

  it("base stub du build : temporaire, sans appel Prisma", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    expect(await lireNatureRepli("marie-lyon")).toBe("temporaire");
    expect(m.findFirst).not.toHaveBeenCalled();
  });

  it("erreur de lecture : temporaire, ne lève jamais", async () => {
    m.findFirst.mockRejectedValue(new Error("x"));
    expect(await lireNatureRepli("marie-lyon")).toBe("temporaire");
  });

  it("aucune ligne mais empreinte : définitif", async () => {
    m.findFirst.mockResolvedValue(null);
    m.empreinte.mockResolvedValue(true);
    expect(await lireNatureRepli("marie-lyon")).toBe("definitif");
  });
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
  it("fin certaine → 308 ; sinon 307", async () => {
    m.findFirst.mockResolvedValue({
      status: "retire",
      withdrawnBy: "demission",
      erasureRequestedAt: null,
    });
    await expect(allerAuRepli("marie-lyon")).rejects.toThrow(`PERMANENT ${CIBLE_REPLI}`);
    m.findFirst.mockResolvedValue({
      status: "retire",
      withdrawnBy: "personne",
      erasureRequestedAt: null,
    });
    await expect(allerAuRepli("marie-lyon")).rejects.toThrow(`TEMPORAIRE ${CIBLE_REPLI}`);
  });
});
