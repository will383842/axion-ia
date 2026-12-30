/**
 * 30/12/2026 — Les 8 gabarits 2027 étaient codés mais jamais affichés : seul leur JSON-LD était lu, la page
 * rendait le corps brut avec un `data-gabarit`. Cet essai rend la page d'article, gabarit par gabarit, et rougit
 * si les blocs ou la feuille sont de nouveau débranchés. Il couvre aussi l'aperçu des gabarits (mêmes exemples).
 */
import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("next/image", () => ({
  default: (p: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={String(p.src)} alt={String(p.alt)} />
  ),
}));
vi.mock("next/link", () => ({
  default: (p: { href: string; className?: string; children?: ReactNode }) => (
    <a href={p.href} className={p.className}>
      {p.children}
    </a>
  ),
}));

import { CorpsArticle2027, type PropsArticle2027 } from "@/app/[locale]/blog/_v2027/CorpsArticle";
import { fusionnerJsonLd2027 } from "@/app/[locale]/blog/_v2027/jsonld-2027";
import { propsExempleArticle } from "@/app/[locale]/blog/apercu-gabarit/[gabarit]/exemple-article";
import { faqPageUnique } from "@/components/content-gen/faq-page-unique";
import { texteLisible } from "@/lib/seo/gabarits-articles-jsonld";
import { GABARITS_ARTICLE, type GabaritArticle } from "@/server/content-gen/blog/gabarits";

const ID = "https://axion-ia.com/fr/blog/exemple-gabarit#article";
const BLOG_POSTING = {
  "@context": "https://schema.org",
  "@type": "BlogPosting",
  "@id": ID,
  headline: "Titre",
  citation: [{ "@type": "CreativeWork", url: "https://exemple.test/s", name: "Source" }],
  isBasedOn: [{ "@type": "CreativeWork", url: "https://exemple.test/s", name: "Source" }],
};

const rendre = (gabarit: GabaritArticle, plus: Partial<PropsArticle2027> = {}): string =>
  renderToStaticMarkup(
    <CorpsArticle2027
      {...propsExempleArticle(gabarit)}
      apercu={false}
      jsonLd={[BLOG_POSTING]}
      {...plus}
    />,
  );
const sansTetes = (h: string) => h.replace(/<(style|script)\b[\s\S]*?<\/\1>/g, "");
const article = (h: string) => /<article[\s\S]*<\/article>/.exec(sansTetes(h))?.[0] ?? "";
const mots = (h: string) =>
  texteLisible(
    h.replace(/<\/?(?:summary|small|dt|dd|figcaption|caption|details|span|b|a)\b[^>]*>/g, " "),
  ).replace(/\s+/g, " ");
const compter = (h: string, m: RegExp | string) => h.split(m).length - 1;
const graphe = (h: string): Array<Record<string, unknown>> =>
  [...h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(
    (m) => {
      const j = JSON.parse(m[1] ?? "{}") as Record<string, unknown>;
      return (j["@graph"] as Array<Record<string, unknown>>) ?? [j];
    },
  );

/** Morceaux de texte du corps d'entrée : chacun doit se retrouver à l'écran. */
const morceaux = (html: string) =>
  html
    .split(/<[^>]+>/)
    .map((t) => texteLisible(t))
    .filter((t) => t.length > 1);

const DISTINCTIF: Record<GabaritArticle, ReadonlyArray<string>> = {
  analyse: ['class="g-trio"', 'class="a-cit bl-cit"'],
  guide: ['<ol class="g-et">', 'id="etape-3"', '<section class="a-ver"'],
  comparatif: ['class="cmp-duel"', 'class="cmp-tab"', "cellule cellule--partiel"],
  selection: ['class="g-neutre"', "<small>1 sur 4</small>", 'class="g-synthese"'],
  cas: ['class="g-ctx"', 'class="g-frise"', 'class="g-coches"'],
  definition: ['class="g-def"', 'class="g-conf"', 'class="g-lies"'],
  faq: ['class="g-qs"', 'class="g-qn"', 'class="g-enc"'],
  chiffres: ['class="g-band"', 'class="g-big"', 'class="g-bars"', 'class="g-lire"'],
};

afterEach(() => vi.unstubAllEnvs());

describe.each(GABARITS_ARTICLE)("gabarit 2027 « %s » affiché", (gabarit) => {
  const { html: corps } = propsExempleArticle(gabarit);
  const h = rendre(gabarit);
  const a = article(h);

  it("sa feuille est écrite, une seule fois, et porte ses blocs", () => {
    const chemin = `/refonte/pages/blog-gabarit-${gabarit}.css`;
    expect(compter(h, `data-feuille="${chemin}"`)).toBe(1);
    expect(compter(h, 'data-feuille="/refonte/pages/partenaires.css"')).toBe(1);
    const css = readFileSync(`public${chemin}`, "utf8");
    // Sous `.p27 .bgp .bl-prose` : plus fort que le corps par défaut de blog.css, sinon rien ne se voit.
    for (const l of css.split("\n").filter((x) => /^\s*\.[a-z]/.test(x)))
      expect(l.trim()).toMatch(/^\.p27 \.bgp \.bl-prose /);
  });

  it("ses blocs distinctifs sont dans l'article", () => {
    for (const b of DISTINCTIF[gabarit]) expect(a).toContain(b);
  });

  it("tout le texte du corps est là, sans doublon", () => {
    const vu = mots(a);
    const tous = morceaux(corps);
    for (const t of tous) expect(vu, t).toContain(t);
    // Un titre de section n'apparaît qu'au sommaire et à sa place.
    for (const m of corps.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)) {
      const titre = texteLisible(m[1] ?? "");
      const dansCorps = mots(a.replace(/<nav class="a-som"[\s\S]*?<\/nav>/, ""));
      expect(compter(dansCorps, titre), titre).toBeLessThanOrEqual(1);
    }
  });

  it("chaque ancre interne mène à un élément unique", () => {
    const ids = [...sansTetes(h).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of a.matchAll(/href="#([^"]+)"/g)) expect(ids).toContain(m[1]);
    const etat = /<nav class="a-som"/.test(a);
    expect(etat).toBe(true);
  });

  it("un seul BlogPosting, un seul BreadcrumbList, un seul FAQPage au plus", () => {
    const types = graphe(h).map((n) => n["@type"]);
    expect(types.filter((t) => t === "BlogPosting")).toHaveLength(1);
    expect(types.filter((t) => t === "BreadcrumbList")).toHaveLength(1);
    expect(types.filter((t) => t === "FAQPage").length).toBeLessThanOrEqual(1);
  });

  it("aucun JSON-LD dans l'aperçu", () => {
    expect(rendre(gabarit, { apercu: true, jsonLd: [] })).not.toContain("application/ld+json");
  });

  it("corps qui ne correspond pas au gabarit : complet et lisible, jamais vide", () => {
    for (const html of [
      "<p>Texte seul, sans titre.</p>",
      '<h2 id="x">Un titre</h2><p>Du texte <a href="/fr/appel">avec un lien</a>.</p><p><img src="/i.png" alt="Schéma"></p>',
      '<h2>Sans ancre</h2><p>Un paragraphe.</p><div><h2 id="d">Titre dans un bloc</h2><p>Suite.</p></div>',
    ]) {
      const r = article(rendre(gabarit, { html, sommaire: [], releve: null, villeNom: null }));
      for (const t of morceaux(html)) expect(mots(r)).toContain(t);
      expect(compter(r, '<img src="/i.png"')).toBe(compter(html, "<img"));
      expect(compter(r, 'href="/fr/appel">avec un lien')).toBe(compter(html, "avec un lien"));
    }
  });
});

describe("contrat de `gabarits/types.ts`", () => {
  it("Cas et Chiffres complètent le BlogPosting de la page, sans rien lui retirer", () => {
    const cas = graphe(rendre("cas")).find((n) => n["@type"] === "BlogPosting");
    expect(cas).toMatchObject({
      headline: "Titre",
      contentLocation: { "@type": "Place", name: "Grenoble" },
    });
    const chiffres = graphe(rendre("chiffres")).find((n) => n["@type"] === "BlogPosting");
    expect(chiffres?.["citation"]).toHaveLength(2);
    expect(chiffres?.["isBasedOn"]).toEqual([
      BLOG_POSTING.isBasedOn[0],
      { "@id": "https://axion-ia.com/fr/observatoire-ia#dataset" },
    ]);
  });

  it("un fragment d'article sans article à compléter est ignoré", () => {
    expect(fusionnerJsonLd2027([], [{ "@type": "BlogPosting", "@id": ID }])).toEqual([]);
    expect(fusionnerJsonLd2027([], [{ "@context": "x", "@type": "HowTo" }])).toEqual([
      { "@type": "HowTo" },
    ]);
  });

  it("pointEncart : l'encart de la Sélection précède le tableau, jamais entre deux options", () => {
    const a = article(rendre("selection"));
    const encart = a.indexOf('class="pa-encart');
    expect(encart).toBeGreaterThan(a.indexOf("4 sur 4"));
    expect(encart).toBeLessThan(a.indexOf('class="g-synthese"'));
  });

  it("systemeInterdit : jamais Systeme.io sur Sélection ni Comparatif", () => {
    for (const g of ["selection", "comparatif"] as const)
      expect(article(rendre(g))).not.toContain("sy-enc");
  });

  it("sansSommaire : une définition courte n'a pas de sommaire", () => {
    const html =
      "<p>Def.</p>" + ["a", "b", "c"].map((i) => `<h2 id="${i}">T ${i}</h2><p>x</p>`).join("");
    expect(article(rendre("definition", { html }))).not.toContain('class="a-som"');
    expect(article(rendre("analyse", { html }))).toContain('class="a-som"');
  });

  it("Chiffres sans relevé : repli sur Analyse, feuille comprise", () => {
    const h = rendre("chiffres", { releve: null });
    expect(h).toContain("/refonte/pages/blog-gabarit-analyse.css");
    expect(h).not.toContain('class="g-big"');
  });
});

describe("une seule FAQ, un texte montré une fois", () => {
  const items = [{ question: "Une question en plus ?", answer: "Une réponse assez longue ici." }];

  it.each(["faq", "analyse"] as const)(
    "%s : les questions restantes rejoignent la FAQ du corps",
    (gabarit) => {
      const { html } = propsExempleArticle("faq");
      const { restantes, jsonLd } = faqPageUnique(items, html);
      const h = rendre(gabarit, {
        html,
        faqItems: restantes,
        faqSansJsonLd: true,
        jsonLd: [BLOG_POSTING, jsonLd as Record<string, unknown>],
      });
      expect(sansTetes(h)).not.toContain('id="faq"');
      expect(compter(sansTetes(h), "Une réponse assez longue ici.")).toBe(1);
      const pages = graphe(h).filter((n) => n["@type"] === "FAQPage");
      expect(pages).toHaveLength(1);
      expect(pages[0]?.["mainEntity"]).toHaveLength(6);
    },
  );

  it("« L'essentiel » identique au premier paragraphe : montré une seule fois", () => {
    const texte = "La réponse tient en une phrase.";
    const html = `<p>${texte}</p><h2 id="a">Suite</h2><p>x</p>`;
    for (const g of ["analyse", "definition"] as const)
      expect(compter(article(rendre(g, { html, essentiel: texte, releve: null })), texte)).toBe(1);
  });
});
