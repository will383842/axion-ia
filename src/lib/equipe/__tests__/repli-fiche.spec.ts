import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  findFirst: vi.fn(),
  empreinte: vi.fn(),
  sollicitable: vi.fn(),
  reglage: vi.fn(),
  redirect: vi.fn((c: string) => {
    throw new Error(`TEMPORAIRE ${c}`);
  }),
  permanentRedirect: vi.fn((c: string) => {
    throw new Error(`PERMANENT ${c}`);
  }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findFirst: m.findFirst },
    teamMemberReglage: { findUnique: m.reglage },
  },
}));
vi.mock("../redirections", () => ({ estSlugRedirige: m.empreinte }));
vi.mock("@/server/reviews/collaborateur-actif", () => ({
  collaborateurSollicitable: m.sollicitable,
}));
vi.mock("next/navigation", () => ({
  redirect: m.redirect,
  permanentRedirect: m.permanentRedirect,
}));

import { allerAuRepli, ficheApporteurSollicitable, ficheEnPause } from "../repli-fiche";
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

describe("ficheEnPause", () => {
  it("réglage « pause » → vrai ; sinon faux", async () => {
    m.findFirst.mockResolvedValue({ id: "mb-1" });
    m.reglage.mockResolvedValue({ information: "pause" });
    expect(await ficheEnPause("pause-a")).toBe(true);
    m.reglage.mockResolvedValue({ information: "active" });
    expect(await ficheEnPause("pause-b")).toBe(false);
    m.reglage.mockResolvedValue(null);
    expect(await ficheEnPause("pause-c")).toBe(false);
  });

  it("fiche absente ou erreur de lecture → faux (la page reste servie)", async () => {
    m.findFirst.mockResolvedValue(null);
    expect(await ficheEnPause("pause-d")).toBe(false);
    m.findFirst.mockRejectedValue(new Error("x"));
    expect(await ficheEnPause("pause-e")).toBe(false);
  });

  it("base de stub → faux, sans lecture", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    expect(await ficheEnPause("pause-f")).toBe(false);
    expect(m.findFirst).not.toHaveBeenCalled();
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
