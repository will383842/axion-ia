// @vitest-environment node
// Garde SEO R2 (lecture du code) : chaque surface d'une famille éteinte (avis, vidéos, cas concrets)
// garde sa porte. Si quelqu'un retire la garde d'une route, ce test rougit.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (p: string) => readFileSync(join(process.cwd(), "src/app", p), "utf8");

describe("familles éteintes : portes en place", () => {
  it.each([
    ["sitemap-avis.xml/route.ts", /avisPublies(?:Strict)?\(\)[\s\S]{0,80}404/],
    ["sitemap-videos.xml/route.ts", /status:\s*404/],
    ["[locale]/avis/feed.xml/route.ts", /avisPublies\(\)[\s\S]{0,80}404/],
    ["[locale]/cas-concrets/feed.xml/route.ts", /CAS_CONCRETS_AFFICHES[\s\S]{0,80}404/],
  ])("%s répond 404 quand éteint", (fichier, motif) => {
    expect(lire(fichier)).toMatch(motif);
  });

  it("sitemap-index ne liste avis et vidéos que s'ils sont ouverts", () => {
    const s = lire("sitemap-index.xml/route.ts");
    expect(s).toMatch(/path === "\/sitemap-avis\.xml"\) return avisEnLigne/);
    expect(s).toMatch(/path === "\/sitemap-videos\.xml"\) return videosEnLigne\.length > 0/);
  });

  it("pages vidéos : notFound sans vidéo publiée", () => {
    for (const f of [
      "[locale]/videos/page.tsx",
      "[locale]/videos/[slug]/page.tsx",
      "[locale]/videos/theme/[theme]/page.tsx",
      "[locale]/videos/serie/[serie]/page.tsx",
      "[locale]/videos/besoin/[besoin]/page.tsx",
    ]) {
      expect(lire(f), f).toContain("notFound()");
    }
  });

  it("pages avis ouvertes en permanence : noindex si famille éteinte", () => {
    for (const f of ["[locale]/avis/deposer/page.tsx", "[locale]/avis/charte/page.tsx"]) {
      expect(lire(f), f).toMatch(/!\(await avisPublies\(\)\)[\s\S]{0,80}index: false/);
    }
  });

  it("llms-full : avis et vidéos conditionnels", () => {
    const s = lire("llms-full.txt/route.ts");
    expect(s).toContain("sectionVideosLlms(await videosPubliees()");
    expect(s).toMatch(/avisPublies\(\)/);
  });
});
