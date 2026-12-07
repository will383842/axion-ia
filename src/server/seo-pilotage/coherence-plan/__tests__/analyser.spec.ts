import { describe, expect, it } from "vitest";
import {
  classer,
  decoderEntites,
  enteteNoindex,
  extraireCanonique,
  extraireLiensInternes,
  extraireLocs,
  extraireSousPlans,
  metaNoindex,
  nouveauxEcarts,
  normaliserUrl,
} from "../analyser";

const PAGE = "https://axion-ia.com/fr/audit";
const html = (tete: string) => `<html><head>${tete}</head><body></body></html>`;
const canon = (h: string) => `<link rel="canonical" href="${h}">`;

describe("extraction du plan", () => {
  it("ignore image:loc et décode les entités dans les loc", () => {
    const xml = `<urlset><url><loc>https://axion-ia.com/fr/a?x=1&amp;y=2</loc><image:image><image:loc>https://axion-ia.com/i.png</image:loc></image:image></url></urlset>`;
    expect(extraireLocs(xml)).toEqual(["https://axion-ia.com/fr/a?x=1&y=2"]);
  });
  it("l'index liste des sous-plans, pas des pages", () => {
    const xml = `<sitemapindex><sitemap><loc>https://axion-ia.com/sitemap/pages.xml</loc></sitemap></sitemapindex>`;
    expect(extraireSousPlans(xml)).toEqual(["https://axion-ia.com/sitemap/pages.xml"]);
    expect(extraireLocs(xml)).toEqual([]);
  });
  it("URL accentuée (500 pages) conservée", () => {
    const xml = `<urlset><url><loc>https://axion-ia.com/fr/implantations/île-de-france</loc></url></urlset>`;
    expect(extraireLocs(xml)[0]).toContain("île-de-france");
  });
});

describe("balises et en-têtes noindex", () => {
  it("meta robots noindex, none, googlebot ; ordre des attributs libre", () => {
    expect(metaNoindex(html('<meta name="robots" content="noindex,follow">'))).toBe(true);
    expect(metaNoindex(html('<meta content="none" name="robots">'))).toBe(true);
    expect(metaNoindex(html('<meta name="googlebot" content="index, noindex">'))).toBe(true);
    expect(metaNoindex(html('<meta name="robots" content="index,follow">'))).toBe(false);
    expect(metaNoindex(html('<meta name="description" content="noindex">'))).toBe(false);
  });
  it("X-Robots-Tag : général, googlebot, autre agent, date d'expiration", () => {
    expect(enteteNoindex("noindex")).toBe(true);
    expect(enteteNoindex("none")).toBe(true);
    expect(enteteNoindex("googlebot: noindex")).toBe(true);
    expect(enteteNoindex("otherbot: noindex")).toBe(false);
    expect(enteteNoindex("index, follow")).toBe(false);
    expect(enteteNoindex(null)).toBe(false);
    expect(enteteNoindex("noarchive, unavailable_after: 25 Jun 2030 15:00:00 PST")).toBe(false);
  });
});

describe("canonique : entités HTML décodées", () => {
  it("&amp; dans le href = la même URL que `&`", () => {
    const url = "https://axion-ia.com/fr/x?a=1&b=2";
    expect(extraireCanonique(html(canon("https://axion-ia.com/fr/x?a=1&amp;b=2")), url)).toBe(url);
  });
  it("relative, barre finale et ordre des attributs", () => {
    expect(extraireCanonique(html('<link href="/fr/audit/" rel="canonical">'), PAGE)).toBe(PAGE);
  });
  it("absente : null", () => {
    expect(extraireCanonique(html(""), PAGE)).toBeNull();
  });
  it("decoderEntites", () => {
    expect(decoderEntites("a&amp;b &#233; &#xE9; &quot;")).toBe('a&b é é "');
  });
});

describe("classer", () => {
  const ok = { statut: 200, html: html(canon(PAGE)), typeContenu: "text/html; charset=utf-8" };
  it("ok", () => expect(classer(PAGE, ok, true)).toBe("ok"));
  it("injoignable", () => expect(classer(PAGE, { statut: null }, true)).toBe("injoignable"));
  it("301 et 308 : redirection", () => {
    expect(classer(PAGE, { statut: 301 }, true)).toBe("redirection");
    expect(classer(PAGE, { statut: 308 }, true)).toBe("redirection");
  });
  it("404 et 500 : statut_non_200", () => {
    expect(classer(PAGE, { statut: 404 }, true)).toBe("statut_non_200");
    expect(classer(PAGE, { statut: 500 }, true)).toBe("statut_non_200");
  });
  it("noindex en-tête, noindex balise (sur une page 200)", () => {
    expect(classer(PAGE, { ...ok, xRobotsTag: "noindex" }, true)).toBe("noindex_entete");
    expect(
      classer(
        PAGE,
        { ...ok, html: html('<meta name="robots" content="noindex">' + canon(PAGE)) },
        true,
      ),
    ).toBe("noindex_meta");
  });
  it("bloquée par robots.txt", () => expect(classer(PAGE, ok, false)).toBe("bloquee_robots"));
  it("canonique absente / différente", () => {
    expect(classer(PAGE, { ...ok, html: html("") }, true)).toBe("canonique_absente");
    expect(classer(PAGE, { ...ok, html: html(canon("https://axion-ia.com/fr/autre")) }, true)).toBe(
      "canonique_differente",
    );
  });
});

describe("liens internes et nouveautés", () => {
  it("garde les liens du même hôte, normalisés et dédoublonnés", () => {
    const h = `<a href="/fr/a/">a</a><a href="https://axion-ia.com/fr/a">a</a><a href="https://autre.fr/x">x</a><a href="#top">t</a><a href="mailto:x@y.fr">m</a>`;
    expect(extraireLiensInternes(h, PAGE)).toEqual(["https://axion-ia.com/fr/a"]);
  });
  it("normaliserUrl", () => {
    expect(normaliserUrl("https://AXION-ia.com/fr/x/#a")).toBe("https://axion-ia.com/fr/x");
    expect(normaliserUrl("https://axion-ia.com/")).toBe("https://axion-ia.com/");
  });
  it("nouveauxEcarts : seulement ceux absents du contrôle précédent", () => {
    const a = { url: "u1", motif: "noindex_meta" as const };
    const b = { url: "u2", motif: "redirection" as const };
    expect(nouveauxEcarts([a, b], ["noindex_meta|u1|"])).toEqual([b]);
  });
});
