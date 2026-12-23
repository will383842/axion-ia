// @vitest-environment node
// Garde SEO R2 : famille « avis » éteinte (bouton éteint ou < 3 avis publiés) = hors de Google.
// - /avis/deposer et /avis/charte restent ouvertes (200) mais passent en noindex ;
// - le flux RSS des avis répond 404 (jamais un flux vide ni une page fermée listée) ;
// - allumée, les deux pages redeviennent indexables et le flux est du XML bien formé.
// Données inventées.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ ouvert: false }));

vi.mock("@/server/reviews/presence", () => ({ avisPublies: async () => h.ouvert }));
vi.mock("@/lib/seo", () => ({
  SITE_URL: "https://exemple.invalid",
  buildProductMetadata: async () => ({ title: "t" }),
  buildWebPageJsonLd: () => ({}),
}));
vi.mock("@/server/reviews/queries", () => ({
  getPublishedReviews: async () => ({
    items: [
      {
        slug: "avis-1",
        title: "Super & <bien>",
        rating: 5,
        comment: "Commentaire inventé « test » & fin",
        authorName: "Alice Test",
        publishedAt: new Date("2026-01-02T00:00:00Z"),
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
  }),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
  redirect: () => {
    throw new Error("NEXT_REDIRECT");
  },
}));
vi.mock("@/i18n/navigation", () => ({
  Link: () => null,
  redirect: () => undefined,
  usePathname: () => "/",
  useRouter: () => ({}),
  getPathname: () => "/",
}));
vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/lib/reviews/display", () => ({ reviewAuthorName: () => "Alice T." }));
vi.mock("@/lib/reviews/dates", () => ({
  datePublicationAffichee: () => new Date("2026-01-02T00:00:00Z"),
}));

const params = { params: Promise.resolve({ locale: "fr" }) };

beforeEach(() => {
  h.ouvert = false;
});

describe("avis éteints : pages ouvertes mais noindex", () => {
  it.each([
    ["deposer", () => import("../deposer/page")],
    ["charte", () => import("../charte/page")],
  ])("/avis/%s : noindex tant que la famille est éteinte", async (_n, charger) => {
    const { generateMetadata } = await charger();
    const meta = await generateMetadata(params as never);
    expect(meta.robots).toEqual({ index: false, follow: true });
  });

  it.each([
    ["deposer", () => import("../deposer/page")],
    ["charte", () => import("../charte/page")],
  ])("/avis/%s : indexable quand les avis sont allumés", async (_n, charger) => {
    h.ouvert = true;
    const { generateMetadata } = await charger();
    const meta = await generateMetadata(params as never);
    // La version 2027 déclare « index » ; l'ancienne ne déclare rien.
    expect(meta.robots ?? {}).not.toMatchObject({ index: false });
  });
});

describe("fraîcheur du noindex", () => {
  // Au build (base stub) la famille est vue éteinte : le noindex prérendu ne doit pas
  // rester plus d'une heure une fois les avis allumés (sitemap-avis liste ces deux pages).
  it.each([
    ["deposer", () => import("../deposer/page")],
    ["charte", () => import("../charte/page")],
  ])("/avis/%s : revalidée au plus tard au bout d'une heure", async (_n, charger) => {
    expect((await charger()).revalidate).toBeLessThanOrEqual(3600);
  });
});

describe("flux RSS des avis", () => {
  it("404 quand la famille est éteinte", async () => {
    const { GET } = await import("../feed.xml/route");
    const r = await GET(new Request("https://exemple.invalid/fr/avis/feed.xml"), params as never);
    expect(r.status).toBe(404);
  });

  it("200, RSS 2.0 échappé, liens /avis/<slug> uniquement quand allumé", async () => {
    h.ouvert = true;
    const { GET } = await import("../feed.xml/route");
    const r = await GET(new Request("https://exemple.invalid/fr/avis/feed.xml"), params as never);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("application/rss+xml");
    const xml = await r.text();
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<rss version="2.0">');
    expect(xml).not.toMatch(/<bien>/);
    expect(xml).toContain("&lt;bien&gt;");
    const liens = [...xml.matchAll(/<item>[\s\S]*?<link>(.*?)<\/link>/g)].map((m) => m[1]);
    expect(liens).toEqual(["https://exemple.invalid/fr/avis/avis-1"]);
  });
});
