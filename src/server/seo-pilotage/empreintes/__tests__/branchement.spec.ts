import { describe, expect, it, vi } from "vitest";
import { tacheCoherencePlan } from "../../coherence-plan";

const BASE = "https://axion-ia.com";
const MAINTENANT = new Date("2026-12-08T03:00:00Z");
const page = (url: string, texte: string) =>
  `<html><head><link rel="canonical" href="${url}"></head><body><main><p>${texte}</p></main><footer>pied</footer></body></html>`;

function reseau() {
  const table: Record<string, { status: number; body: string }> = {
    [`${BASE}/sitemap-index.xml`]: {
      status: 200,
      body: `<sitemapindex><sitemap><loc>${BASE}/sitemap/pages.xml</loc></sitemap></sitemapindex>`,
    },
    [`${BASE}/sitemap/pages.xml`]: {
      status: 200,
      body: `<urlset><url><loc>${BASE}/fr/a</loc><lastmod>2026-11-20T08:00:00.000Z</lastmod></url><url><loc>${BASE}/fr/b</loc></url></urlset>`,
    },
    [`${BASE}/robots.txt`]: { status: 200, body: "User-agent: *\n" },
    [`${BASE}/fr/a`]: { status: 200, body: page(`${BASE}/fr/a`, "texte a") },
    [`${BASE}/fr/b`]: { status: 200, body: page(`${BASE}/fr/b`, "texte b") },
  };
  const fetchImpl = vi.fn(async (url: string | URL) => {
    const r = table[String(url)];
    return r
      ? new Response(r.body, { status: r.status, headers: { "content-type": "text/html" } })
      : new Response("", { status: 404 });
  });
  return fetchImpl as unknown as typeof fetch;
}

function prisma() {
  const lignes = new Map<string, Record<string, unknown>>();
  const empreintes = {
    findMany: vi.fn(async () => []),
    createMany: vi.fn(async (a: { data: Array<{ chemin: string }> }) => {
      for (const d of a.data) lignes.set(d.chemin, d);
      return {};
    }),
    update: vi.fn(),
    groupBy: vi.fn(async () => []),
    aggregate: vi.fn(async () => ({ _max: { verifieeLe: null } })),
    updateMany: vi.fn(async () => ({})),
  };
  return {
    prisma: {
      contentGenConfig: { findUnique: vi.fn(async () => null), upsert: vi.fn(async () => ({})) },
      seoPageEmpreinte: empreintes,
    } as never,
    empreintes,
    lignes,
  };
}

const deps = (p: unknown, env: Record<string, string>) => ({
  prisma: p as never,
  fetchImpl: reseau(),
  env,
  base: BASE,
  maintenant: () => MAINTENANT,
  pause: async () => {},
});

describe("empreintes dans le contrôle du plan (V2-6)", () => {
  it("SEO_EMPREINTES_ENABLED éteint : aucune lecture ni écriture de la table", async () => {
    const m = prisma();
    await tacheCoherencePlan(deps(m.prisma, { SEO_COHERENCE_PLAN_ENABLED: "true" }));
    for (const f of Object.values(m.empreintes)) expect(f).not.toHaveBeenCalled();
  });

  it("allumé : amorçage sur le lastmod annoncé, sinon le début du jour de Paris", async () => {
    const m = prisma();
    await tacheCoherencePlan(
      deps(m.prisma, { SEO_COHERENCE_PLAN_ENABLED: "true", SEO_EMPREINTES_ENABLED: "true" }),
    );
    expect([...m.lignes.keys()].sort()).toEqual(["/fr/a", "/fr/b"]);
    expect((m.lignes.get("/fr/a")!["modifieeLe"] as Date).toISOString()).toBe(
      "2026-11-20T08:00:00.000Z",
    );
    expect((m.lignes.get("/fr/b")!["modifieeLe"] as Date).toISOString()).toBe(
      "2026-12-08T00:00:00.000Z",
    );
    expect(m.lignes.get("/fr/a")!["empreinte"]).toMatch(/^[a-f0-9]{64}$/);
  });

  it("SEO_COHERENCE_PLAN_ENABLED éteint : la tâche saute, donc aucun suivi", async () => {
    const m = prisma();
    const r = await tacheCoherencePlan(deps(m.prisma, { SEO_EMPREINTES_ENABLED: "true" }));
    expect(r).toEqual({ issue: "saute", motif: "eteint" });
    expect(m.empreintes.createMany).not.toHaveBeenCalled();
  });

  it("table absente : le contrôle du plan se termine quand même", async () => {
    const m = prisma();
    m.empreintes.findMany.mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }));
    const r = await tacheCoherencePlan(
      deps(m.prisma, { SEO_COHERENCE_PLAN_ENABLED: "true", SEO_EMPREINTES_ENABLED: "true" }),
    );
    expect(r).toMatchObject({ issue: "fait", termine: true });
  });
});
