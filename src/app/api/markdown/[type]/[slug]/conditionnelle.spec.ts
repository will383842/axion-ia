/**
 * @vitest-environment node
 */
// H6 : la version Markdown répond 304 à une lecture conditionnelle, 200 complet si le corps change.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({ corps: "<p>Premier corps</p>" }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    articleTranslation: {
      findFirst: async () => ({
        title: "Titre",
        excerpt: null,
        body: h.corps,
        bodyText: null,
        updatedAt: new Date("2026-12-01T10:00:00Z"),
        article: { indexationTier: "tier_1_indexable" },
      }),
    },
    fAQ: { findFirst: async () => null, findMany: async () => [] },
  },
}));

import { GET } from "./route";

const appeler = (entetes: Record<string, string> = {}, methode = "GET") =>
  GET(
    new Request("https://axion-ia.com/api/markdown/blog/x", {
      method: methode,
      headers: entetes,
    }) as never,
    {
      params: Promise.resolve({ type: "blog", slug: "x" }),
    },
  );

describe("/api/markdown : lecture conditionnelle (H6)", () => {
  it("200 avec ETag et Last-Modified, puis 304 sans corps avec cet ETag", async () => {
    const r1 = await appeler();
    expect(r1.status).toBe(200);
    const etag = r1.headers.get("etag");
    expect(etag).toMatch(/^W\/"[0-9a-f]{16}"$/);
    expect(r1.headers.get("last-modified")).toBe("Tue, 01 Dec 2026 10:00:00 GMT");
    const r2 = await appeler({ "If-None-Match": etag ?? "" });
    expect(r2.status).toBe(304);
    expect(await r2.text()).toBe("");
    expect(r2.headers.get("x-robots-tag")).toBe("noindex");
    expect(r2.headers.get("cache-control")).toContain("max-age=3600");
  });

  it("le corps change : l'ancien ETag ne donne PAS de 304 (jamais de page périmée)", async () => {
    h.corps = "<p>Premier corps</p>";
    const etag = (await appeler()).headers.get("etag") ?? "";
    h.corps = "<p>Corps modifié</p>";
    const r = await appeler({ "If-None-Match": etag });
    expect(r.status).toBe(200);
    expect(await r.text()).toContain("Corps modifié");
  });

  it("If-Modified-Seul n'est pas honoré (la date de repli ne prouve rien)", async () => {
    const r = await appeler({ "If-Modified-Since": "Tue, 01 Dec 2026 10:00:00 GMT" });
    expect(r.status).toBe(200);
  });
});
