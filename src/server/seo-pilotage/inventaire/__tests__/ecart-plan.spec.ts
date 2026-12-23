import { describe, expect, it, vi } from "vitest";
import { calculerEcartPlan, ecartPlanActif, lireEcartPlan, majEcartPlan } from "../ecart-plan";

const BASE = "https://axion-ia.com";

function faux(opts: {
  supprimees?: string[];
  articles?: Array<{ slug: string; status: string }>;
  kb?: Array<{ slug: string; type: string; status: string; deletedAt: Date | null }>;
}) {
  return {
    siteRoute: {
      findMany: vi.fn(async () => (opts.supprimees ?? []).map((p) => ({ pathRendered: p }))),
    },
    articleTranslation: {
      findMany: vi.fn(async () =>
        (opts.articles ?? []).map((a) => ({ slug: a.slug, article: { status: a.status } })),
      ),
    },
    knowledgeTranslation: {
      findMany: vi.fn(async () =>
        (opts.kb ?? []).map((k) => ({
          slug: k.slug,
          entry: { type: k.type, status: k.status, deletedAt: k.deletedAt },
        })),
      ),
    },
    contentGenConfig: { upsert: vi.fn(async () => ({})), findUnique: vi.fn() },
  };
}

describe("écart plan ↔ base", () => {
  it("3 routes publiques dont 1 hors plan : 1 écart", async () => {
    const r = await calculerEcartPlan(faux({}) as never, {
      cheminsDuPlan: new Set(["/fr/a", "/fr/b"]),
      routesIndexables: new Set(["/fr/a", "/fr/b", "/fr/c"]),
      routesVivantes: new Set(["/fr/a", "/fr/b", "/fr/c"]),
    });
    expect(r.horsPlan).toEqual({ total: 1, chemins: ["/fr/c"] });
    expect(r.retireesAuPlan).toEqual({ total: 0, chemins: [] });
  });

  it("un fait supprimé, un article dépublié et une route retirée encore au plan : comptés", async () => {
    const p = faux({
      supprimees: ["/fr/vieille"],
      articles: [{ slug: "brouillon", status: "draft" }],
      kb: [{ slug: "fait", type: "fact", status: "published", deletedAt: new Date() }],
    });
    const r = await calculerEcartPlan(p as never, {
      cheminsDuPlan: new Set(["/fr/blog/brouillon", "/fr/connaissances/fait", "/fr/vieille"]),
      routesIndexables: new Set(),
      routesVivantes: new Set(),
    });
    expect(r.retireesAuPlan.chemins).toEqual(["/fr/blog/brouillon", "/fr/vieille"]);
  });

  it("une page encore publiée par une autre source n'est jamais « retirée »", async () => {
    const p = faux({
      supprimees: ["/fr/blog/x"],
      articles: [{ slug: "x", status: "published" }],
    });
    const r = await calculerEcartPlan(p as never, {
      cheminsDuPlan: new Set(["/fr/blog/x"]),
      routesIndexables: new Set(),
      routesVivantes: new Set(),
    });
    expect(r.retireesAuPlan.total).toBe(0);
  });
});

describe("interrupteur et relevé", () => {
  it("éteint par défaut : rien n'est lu ni écrit", async () => {
    const p = faux({});
    expect(ecartPlanActif({ SEO_ECART_PLAN_ENABLED: "1" })).toBe(false);
    await majEcartPlan(p as never, { adressesPlan: [`${BASE}/fr/a`], env: {} } as never);
    expect(p.contentGenConfig.upsert).not.toHaveBeenCalled();
    expect(p.siteRoute.findMany).not.toHaveBeenCalled();
  });

  it("plan illisible : le relevé précédent est gardé", async () => {
    const p = faux({});
    await majEcartPlan(p as never, {
      adressesPlan: null,
      routesIndexables: new Set(),
      routesVivantes: new Set(),
      jour: "2026-12-23",
      env: { SEO_ECART_PLAN_ENABLED: "true" },
    });
    expect(p.contentGenConfig.upsert).not.toHaveBeenCalled();
  });

  it("jamais écrit : null, pas un zéro", async () => {
    const p = { contentGenConfig: { findUnique: vi.fn(async () => null) } };
    expect(await lireEcartPlan(p as never)).toBeNull();
  });
});
