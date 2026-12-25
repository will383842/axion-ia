// @vitest-environment node
import { describe, expect, it } from "vitest";

import { analyserBalisageServi } from "../controle-balisage-servi";

const D = "d".repeat(130);
const jsonld = JSON.stringify([
  {
    "@type": "BlogPosting",
    headline: "Titre",
    datePublished: "2026-12-01",
    dateModified: "2026-12-02",
    author: { "@type": "Person", name: "A" },
    publisher: { "@id": "#organization" },
  },
  { "@type": "BreadcrumbList" },
]);

function page(o: { head?: string; body?: string; titre?: string } = {}): string {
  return `<html><head><title>${o.titre ?? "Un titre d'article assez long · Axion-IA.com"}</title>
<meta name="description" content="${D}"/><meta name="robots" content="index, follow, max-image-preview:large"/>
<meta name="twitter:card" content="summary_large_image"/><meta property="article:published_time" content="2026-12-01"/>
<script type="application/ld+json">${jsonld}</script>${o.head ?? ""}</head>
<body><h1>T</h1><h2>a</h2><h2>b</h2><h2>c</h2><h2>Sources</h2><h2>FAQ</h2>${o.body ?? ""}</body></html>`;
}
const codes = (h: string) => analyserBalisageServi(h).map((e) => e.code);

describe("analyserBalisageServi (audit § 6)", () => {
  it("page conforme : aucun écart", () => expect(codes(page())).toEqual([]));
  it("title vide, trop court ou à marque double", () => {
    expect(codes(page({ titre: "" }))).toContain("titre-invalide");
    expect(codes(page({ titre: "Court" }))).toContain("titre-invalide");
    expect(codes(page({ titre: "Un titre assez long · Axion-IA.com · Axion-IA.com" }))).toContain(
      "titre-invalide",
    );
  });
  it("méta-description absente ou hors 120-160", () => {
    expect(codes(page().replace(/<meta name="description"[^>]*>/, ""))).toContain(
      "description-invalide",
    );
    expect(codes(page().replace(D, "courte"))).toContain("description-invalide");
  });
  it("robots noindex ou sans grand aperçu", () => {
    expect(codes(page().replace("index, follow", "noindex, follow"))).toContain("robots-invalide");
    expect(codes(page().replace(", max-image-preview:large", ""))).toContain("robots-invalide");
  });
  it("zéro ou deux H1", () => {
    expect(codes(page().replace("<h1>T</h1>", ""))).toContain("h1-invalide");
    expect(codes(page({ body: "<h1>bis</h1>" }))).toContain("h1-invalide");
  });
  it("H2 : Sources et FAQ ne comptent pas, moins de 3 refusé", () => {
    expect(codes(page().replace("<h2>c</h2>", ""))).toContain("h2-invalide");
  });
  it("JSON-LD sans dateModified ni fil d'Ariane", () => {
    const h = page()
      .replace('"dateModified":"2026-12-02",', "")
      .replace(',{"@type":"BreadcrumbList"}', "");
    const d = analyserBalisageServi(h).filter((e) => e.code === "jsonld-incomplet");
    expect(d.map((e) => e.detail).join(" ")).toMatch(/dateModified/);
    expect(d.map((e) => e.detail).join(" ")).toMatch(/BreadcrumbList/);
  });
  it("balises de partage manquantes", () => {
    expect(codes(page().replace("summary_large_image", "summary"))).toContain("partage-incomplet");
    expect(codes(page().replace(/<meta property="article:published_time"[^>]*>/, ""))).toContain(
      "partage-incomplet",
    );
  });
  it("photo Unsplash servie sans crédit du photographe", () => {
    expect(codes(page({ body: '<img src="https://images.unsplash.com/x.jpg">' }))).toContain(
      "image-tierce",
    );
    expect(
      codes(
        page({
          body: '<img src="https://images.unsplash.com/photo-1-a"><img src="https://images.unsplash.com/photo-2-b"><a href="https://unsplash.com/@jane">Jane</a>',
        }),
      ),
    ).toContain("image-tierce");
  });
  it("F122 : photo Unsplash créditée (lien du photographe par photo) : admise", () => {
    const body =
      '<img src="https://images.unsplash.com/photo-1-a"><a href="https://unsplash.com/@jane?utm_source=axion-ia">Jane</a>' +
      '<img src="https://images.unsplash.com/photo-2-b"><a href="https://unsplash.com/@omar">Omar</a>';
    expect(codes(page({ body }))).not.toContain("image-tierce");
  });
});
