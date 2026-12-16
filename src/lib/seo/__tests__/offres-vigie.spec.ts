import { afterEach, describe, expect, it, vi } from "vitest";

const findMany = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: { jobOffer: { findMany } } }));
vi.mock("@/lib/careers/offre-ouverte", () => ({ estOffreVivier: () => true }));
vi.mock("@/lib/careers/job-offers", () => ({ SLUGS_OFFRES_REDIRIGEES: ["ancienne"] }));
const construire = vi.hoisted(() => vi.fn());
vi.mock("@/lib/seo/job-posting", () => ({ buildJobPostingJsonLd: construire }));
import {
  bilanPlanContreJobPosting,
  compterPlanContreJobPosting,
  controlerOffresVivierPerimees,
  offresVivierPerimees,
} from "../offres-vigie";

const NOW = new Date("2026-12-16T00:00:00Z");
const jours = (n: number) => new Date(NOW.getTime() - n * 24 * 3600 * 1000);

afterEach(() => {
  delete process.env.JSONLD_VALIDATEUR_ENABLED;
  findMany.mockReset();
  construire.mockReset();
  vi.restoreAllMocks();
});

describe("offresVivierPerimees", () => {
  it("garde les offres sans validThrough, non touchées depuis 30 jours", () => {
    const r = offresVivierPerimees(
      [
        { slug: "vieille", validThrough: null, updatedAt: jours(31) },
        { slug: "pile", validThrough: null, updatedAt: jours(30) },
        { slug: "recente", validThrough: null, updatedAt: jours(5) },
        { slug: "datee", validThrough: jours(-10), updatedAt: jours(90) },
      ],
      NOW,
    );
    expect(r).toEqual(["pile", "vieille"]);
  });
});

describe("controlerOffresVivierPerimees", () => {
  it("drapeau coupé : null, aucune requête", async () => {
    expect(await controlerOffresVivierPerimees(NOW)).toBeNull();
    expect(findMany).not.toHaveBeenCalled();
  });
  it("drapeau actif : alerte console, aucune écriture", async () => {
    process.env.JSONLD_VALIDATEUR_ENABLED = "true";
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    findMany.mockResolvedValue([{ slug: "vieille", validThrough: null, updatedAt: jours(40) }]);
    expect(await controlerOffresVivierPerimees(NOW)).toEqual(["vieille"]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("vieille"));
    expect(Object.keys(findMany.mock.calls[0]![0])).not.toContain("data");
  });
});

const offre = (slug: string, x: object = {}) =>
  ({
    slug,
    status: "published",
    filledAt: null,
    indexationTier: "tier_1_indexable",
    validThrough: null,
    ...x,
  }) as never;

describe("plan carrières contre JobPosting", () => {
  it("compte les URL du plan et les JobPosting émis (fixture)", () => {
    construire.mockImplementation((o: { slug: string }) => (o.slug === "sans-lieu" ? null : {}));
    const b = bilanPlanContreJobPosting(
      [
        offre("a"),
        offre("sans-lieu"),
        offre("ancienne"),
        offre("brouillon", { status: "draft" }),
        offre("expiree", { validThrough: jours(1) }),
      ],
      NOW,
    );
    expect(b).toEqual({ urlsPlan: 2, jobPostingsEmis: 1, sansJobPosting: ["sans-lieu"] });
  });

  it("drapeau coupé : null", async () => {
    expect(await compterPlanContreJobPosting()).toBeNull();
    expect(findMany).not.toHaveBeenCalled();
  });

  it("alerte dès la première baisse, pas à l'identique ni à la hausse", async () => {
    process.env.JSONLD_VALIDATEUR_ENABLED = "true";
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    construire.mockImplementation((o: { slug: string }) => (o.slug === "b" ? null : {}));
    findMany.mockResolvedValue([offre("a"), offre("b")]);
    let memo: number | null = 2;
    const memoire = {
      lire: async () => memo,
      ecrire: async (n: number) => {
        memo = n;
      },
    };
    await compterPlanContreJobPosting({ maintenant: NOW, memoire });
    expect(warn.mock.calls.some((c) => String(c[0]).includes("ALERTE"))).toBe(true);
    expect(memo).toBe(1);
    warn.mockClear();
    await compterPlanContreJobPosting({ maintenant: NOW, memoire });
    expect(warn.mock.calls.some((c) => String(c[0]).includes("ALERTE"))).toBe(false);
  });
});
