// @vitest-environment node
import { describe, expect, it } from "vitest";
import { comparer, compterLiensInternes, mesurerHtml } from "../garde";

const ld = (...blocs: string[]) =>
  blocs.map((b) => `<script type="application/ld+json">${b}</script>`).join("");
const liens = (n: number) =>
  Array.from({ length: n }, (_, i) => `<a href="/fr/page-${i}">p</a>`).join("");

const AVANT = `<html>${ld('{"@type":"JobPosting","title":"t"}', '{"@type":"BreadcrumbList"}')}${liens(20)}</html>`;

describe("garde O3 — mesure", () => {
  it("compte les types, y compris @graph, et les liens internes distincts", () => {
    const h = `<html>${ld('{"@graph":[{"@type":"Organization"},{"@type":["WebPage","Thing"]}]}')}<a href="/a">x</a><a href="/a#z">y</a><a href="https://axion-ia.com/b">z</a><a href="https://exemple.test/c">e</a><a href="//cdn.test/d">c</a></html>`;
    const m = mesurerHtml(h);
    expect(m.types).toEqual({ Organization: 1, WebPage: 1, Thing: 1 });
    expect(m.liens).toBe(2);
    expect(compterLiensInternes("<a href='/q'>q</a>")).toBe(1);
  });
  it("compte les JSON-LD illisibles", () => {
    expect(mesurerHtml(ld("{pas du json")).illisibles).toBe(1);
  });
});

describe("garde O3 — comparaison", () => {
  const base = { offre: mesurerHtml(AVANT) };
  it("JobPosting retiré → échec", () => {
    const pr = {
      offre: mesurerHtml(`<html>${ld('{"@type":"BreadcrumbList"}')}${liens(20)}</html>`),
    };
    const r = comparer(base, pr);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ regle: "type-disparu" });
  });
  it("type en nombre réduit → échec", () => {
    const deux = mesurerHtml(`<html>${ld('{"@type":"Person"}', '{"@type":"Person"}')}</html>`);
    const un = mesurerHtml(`<html>${ld('{"@type":"Person"}')}</html>`);
    expect(comparer({ g: deux }, { g: un })[0]).toMatchObject({ regle: "type-en-baisse" });
  });
  it("type ajouté → succès", () => {
    const pr = {
      offre: mesurerHtml(
        `<html>${ld('{"@type":"JobPosting"}', '{"@type":"BreadcrumbList"}', '{"@type":"FAQPage"}')}${liens(20)}</html>`,
      ),
    };
    expect(comparer(base, pr)).toEqual([]);
  });
  it("liens internes : perte de plus de 5 % → échec, de 5 % ou moins → succès", () => {
    const sans = (n: number) => ({
      offre: mesurerHtml(
        `<html>${ld('{"@type":"JobPosting"}', '{"@type":"BreadcrumbList"}')}${liens(n)}</html>`,
      ),
    });
    expect(comparer(base, sans(18))[0]).toMatchObject({ regle: "liens-en-baisse" });
    expect(comparer(base, sans(19))).toEqual([]);
  });
  it("page témoin manquante → signalée ; gabarit nouveau → ignoré", () => {
    expect(comparer(base, {})[0]).toMatchObject({ regle: "page-manquante" });
    expect(comparer({}, base)).toEqual([]);
  });
});
