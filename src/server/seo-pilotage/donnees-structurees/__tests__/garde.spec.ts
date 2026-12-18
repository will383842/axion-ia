// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { comparer, compterLiensInternes, mesurerHtml, resoudreTemoin, verdict } from "../garde";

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

describe("garde O3 — liens internes, hôte exact", () => {
  it("un hôte qui ne fait que commencer par le domaine du site n'est pas interne", () => {
    const h = `<a href="https://axion-ia.com.exemple.test/x">a</a><a href="https://axion-ia.community/y">b</a><a href="https://www.axion-ia.com/z">c</a><a href="https://axion-ia.com">d</a>`;
    expect(compterLiensInternes(h)).toBe(2);
    expect(
      compterLiensInternes(
        `<a href="https://axion-ia.com.exemple.test/x">a</a><a href="https://axion-ia.community/y">b</a>`,
      ),
    ).toBe(0);
  });
});

describe("garde O3 — étiquette seo-reduction-voulue", () => {
  const r = comparer(
    { g: mesurerHtml(ld('{"@type":"JobPosting"}')) },
    { g: mesurerHtml("<html></html>") },
  );
  it("sans étiquette : erreur, sortie 1", () => {
    const v = verdict(r, false);
    expect(v.code).toBe(1);
    expect(v.lignes[0]).toMatch(/^::error::\[g\] type-disparu/);
  });
  it("avec étiquette : avertissement seulement, sortie 0", () => {
    const v = verdict(r, true);
    expect(v.code).toBe(0);
    expect(v.lignes[0]).toMatch(/^::warning::\[g\] type-disparu/);
  });
  it("aucune régression : sortie 0 même sans étiquette", () => {
    expect(verdict([], false)).toEqual({ code: 0, lignes: [] });
  });
});

describe("garde O3 — témoins d'offres résolus sur la page carrières", () => {
  // Fixture inventée, dans l'ordre réel de la page : lien « candidature spontanée » du bandeau,
  // liste des offres, puis lien vers le configurateur du widget en bas de page.
  const carrieres = [
    '<a href="/fr/carrieres">Carrières</a>',
    '<a href="#offres">Voir les offres</a>',
    '<a href="/fr/carrieres/candidature-spontanee">Candidature spontanée</a>',
    '<a href="/fr/carrieres/offre-essai-a">Offre A</a>',
    '<a href="/fr/carrieres/offre-essai-b">Offre B</a>',
    '<a href="/fr/carrieres/widget-builder">Widget</a>',
    '<a href="/fr/carrieres/widget">Widget</a>',
  ].join("");
  const liste = JSON.parse(
    readFileSync(join(process.cwd(), "scripts/seo/temoins-gabarits.json"), "utf8"),
  ) as { temoins: { gabarit: string; motif?: string; rang?: "premier" | "dernier" }[] };
  const offres = liste.temoins.filter((t) => t.gabarit.startsWith("offre-"));
  it("la liste porte deux témoins d'offre", () => {
    expect(offres).toHaveLength(2);
  });
  it.each(offres.map((t) => [t.gabarit, t] as const))(
    "%s résout une offre, jamais une page fixe de /fr/carrieres",
    (_g, t) => {
      const chemin = resoudreTemoin(carrieres, t.motif ?? "", t.rang ?? "premier");
      expect(chemin).toMatch(/^\/fr\/carrieres\/offre-essai-[ab]$/);
    },
  );
  it("premier et dernier désignent deux offres différentes", () => {
    const [a, b] = offres.map((t) => resoudreTemoin(carrieres, t.motif ?? "", t.rang));
    expect(a).not.toBe(b);
  });
});
