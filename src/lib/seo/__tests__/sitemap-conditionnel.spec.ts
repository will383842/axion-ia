import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { dernierLastmod, reponseSitemapConditionnelle } from "../sitemap-conditionnel";
import { reponseSitemap503 } from "../sitemap-erreur";

const H = { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public" };
const plan = (...lm: string[]) =>
  `<?xml version="1.0"?>\n<urlset>${lm.map((d, i) => `<url><loc>https://x.test/${i}</loc><lastmod>${d}</lastmod></url>`).join("")}</urlset>\n`;
const req = (h: Record<string, string> = {}, method = "GET") =>
  new Request("https://x.test/p.xml", { method, headers: h });

describe("reponseSitemapConditionnelle", () => {
  it("200 avec ETag et Last-Modified = max des lastmod (pas l'heure de génération)", async () => {
    const r = reponseSitemapConditionnelle(
      req(),
      plan("2026-01-01T00:00:00.000Z", "2026-03-05T10:00:00.000Z", "2026-02-01T00:00:00.000Z"),
      H,
    );
    expect(r.status).toBe(200);
    expect(r.headers.get("ETag")).toMatch(/^W\/"[0-9a-f]{16}"$/);
    expect(r.headers.get("Last-Modified")).toBe(new Date("2026-03-05T10:00:00.000Z").toUTCString());
    expect(r.headers.get("Content-Type")).toContain("application/xml");
  });

  it("If-None-Match égal : 304, corps vide", async () => {
    const xml = plan("2026-01-01T00:00:00.000Z");
    const etag = reponseSitemapConditionnelle(req(), xml, H).headers.get("ETag") as string;
    const r = reponseSitemapConditionnelle(req({ "If-None-Match": etag }), xml, H);
    expect(r.status).toBe(304);
    expect(await r.text()).toBe("");
    expect(r.headers.get("ETag")).toBe(etag);
  });

  it("corps changé : ETag différent et pas de 304 sur l'ancien ETag", async () => {
    const a = plan("2026-01-01T00:00:00.000Z");
    const b = plan("2026-01-01T00:00:00.000Z", "2026-01-02T00:00:00.000Z");
    const ea = reponseSitemapConditionnelle(req(), a, H).headers.get("ETag") as string;
    const rb = reponseSitemapConditionnelle(req({ "If-None-Match": ea }), b, H);
    expect(rb.status).toBe(200);
    expect(rb.headers.get("ETag")).not.toBe(ea);
  });

  it("If-Modified-Since seul n'autorise pas de 304 ; HEAD conditionnel : 304", () => {
    const xml = plan("2026-01-01T00:00:00.000Z");
    expect(
      reponseSitemapConditionnelle(req({ "If-Modified-Since": new Date().toUTCString() }), xml, H)
        .status,
    ).toBe(200);
    const etag = reponseSitemapConditionnelle(req(), xml, H).headers.get("ETag") as string;
    expect(
      reponseSitemapConditionnelle(req({ "If-None-Match": etag }, "HEAD"), xml, H).status,
    ).toBe(304);
  });

  it("plan sans lastmod : pas de Last-Modified", () => {
    expect(dernierLastmod("<urlset></urlset>")).toBeUndefined();
    const r = reponseSitemapConditionnelle(undefined, "<urlset></urlset>", H);
    expect(r.headers.get("Last-Modified")).toBeNull();
  });
});

describe("503 inchangé", () => {
  it("reponseSitemap503 : 503, Retry-After, no-store, sans ETag", () => {
    const r = reponseSitemap503();
    expect(r.status).toBe(503);
    expect(r.headers.get("Retry-After")).toBe("300");
    expect(r.headers.get("Cache-Control")).toBe("no-store");
    expect(r.headers.get("ETag")).toBeNull();
  });
});

describe("toutes les routes de plans passent par l'assistant", () => {
  const racine = join(process.cwd(), "src/app");
  const routes = [
    ...readdirSync(racine)
      .filter((d) => /^sitemap-.+\.xml$/.test(d))
      .map((d) => join(racine, d, "route.ts")),
    ...readdirSync(join(racine, "sitemaps")).map((d) => join(racine, "sitemaps", d, "route.ts")),
  ].filter((f) => existsSync(f));

  it("couvre les 21 routes attendues", () => {
    expect(routes.length).toBe(21);
  });

  // P-sitemap-5 : les pages 2 et suivantes (`[fichier]`) n'écrivent aucun corps elles-mêmes, elles
  // délèguent à la fonction de la page 1, contrôlée ci-dessous.
  it.each([
    ["images-blog", "return repondreImagesBlog(page, request);"],
    ["images-fr", "return repondreImagesFr(page, request);"],
  ])("sitemaps/%s/[fichier] délègue à la page 1", (dossier, appel) => {
    const src = readFileSync(join(racine, "sitemaps", dossier, "[fichier]", "route.ts"), "utf8");
    expect(src).toContain(appel);
    expect(src).not.toContain("<urlset");
    expect(src).toMatch(/^export const dynamic = "force-dynamic";/m);
  });

  it.each(routes)("%s", (f) => {
    const src = readFileSync(f, "utf8");
    if (!/^export const dynamic = "force-dynamic";/m.test(src)) {
      // Prérendue au build (figée ou `revalidate`) : lire la requête fait échouer `next build` (PR #4599, 23/12).
      expect(src).toContain("reponseSitemapConditionnelle(undefined,");
      expect(src).toMatch(/GET\(\)/);
    } else {
      expect(src).toContain("reponseSitemapConditionnelle(req,");
      expect(src).toMatch(/GET\(req\?: Request\)/);
    }
    // Le 200 ne se fabrique plus à la main : seuls les 404 « Not found » et le 503 de l'index
    // (corps `<sitemapindex>` vide, statut et en-têtes repris de `reponseSitemap503`) restent bruts.
    const bruts = [...src.matchAll(/new Response\(([^,)]+),\s*([^)]*)\)/g)];
    for (const [, corps, init] of bruts) {
      if (/"Not found"/i.test(corps ?? "")) continue;
      expect(init).toMatch(/status: r\.status, headers: r\.headers/);
      expect(src).toContain("const r = reponseSitemap503();");
    }
    if (/reponseSitemap503/.test(src))
      expect(src).toMatch(/(return|const r =) reponseSitemap503\(\);/);
  });
});
