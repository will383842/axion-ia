/**
 * Brève 2027 (/actualites/[slug] et fiche de la console) : protections reprises de l'ancien gabarit
 * (un seul h1, dates, source, photo et crédit Unsplash), encart « En bref », source à adresse brute,
 * et garde-fou : l'ancien gabarit ne revient pas.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const citations = vi.hoisted(() => ({ liste: [] as unknown[] }));
vi.mock("@/lib/prisma", () => ({
  prisma: { contentCitation: { findMany: async () => citations.liste } },
}));
vi.mock("@/i18n/navigation", () => ({
  getPathname: ({ href, locale }: { href: string; locale: string }) => `/${locale}${href}`,
}));
vi.mock("@/server/content-gen/links/related-articles", () => ({
  findRelatedArticles: async () => [],
  segmentForArticleType: (t: string) => t,
}));
vi.mock("@/server/content-gen/blog/loader", () => ({
  loadAdjacentArticlesByType: async () => ({ prev: voisins.prev, next: null }),
}));

vi.mock("@/content/partenaires/offres", async (importOriginal) => {
  const o = await importOriginal<typeof import("@/content/partenaires/offres")>();
  return {
    ...o,
    get OFFRES_PARRAINAGE() {
      return o.OFFRES_PARRAINAGE.map((x) =>
        x.id === "boursobank" ? { ...x, lien: "https://exemple.test/bourso" } : x,
      );
    },
  };
});
const voisins = vi.hoisted(() => ({ prev: null as { href: string; title: string } | null }));

import { CorpsActualite2027 } from "@/app/[locale]/actualites/[slug]/_v2027/Corps";
import { extraireEnBref } from "@/app/[locale]/actualites/_v2027/corps-habille";

const ARTICLE = {
  id: "7b0c0c0e-0000-4000-8000-000000000001",
  publishedAt: new Date("2026-12-15T09:00:00Z"),
  createdAt: new Date("2026-12-14T09:00:00Z"),
  featuredImage: null,
  featuredImageAltFr: null,
  featuredImagePhotographerName: null,
  featuredImagePhotographerUrl: null,
  newsSourceUrl: "https://eur-lex.europa.eu/eli/reg/2024/1689/oj",
  newsSourceName: "EUR-Lex",
  newsCategory: null,
  publishedAtDateline: null,
  keyTakeaway: null,
  expertQuoteName: null,
  expertQuoteTitle: null,
  expertQuoteText: null,
  faqJson: null,
  indexationTier: "tier_2_noindex_follow",
  category: null,
};

async function rendre(
  article: object = {},
  traduction: object = {},
  maintenant = new Date("2026-12-31T12:00:00Z"),
): Promise<string> {
  const t = {
    title: "AI Act : former vos équipes",
    slug: "ai-act",
    body: "<p>Corps.</p>",
    bodyText: "Corps.",
    excerpt: "Ce que demande le texte.",
    metaDescription: null,
    ogImage: null,
    updatedAt: null,
    article: { ...ARTICLE, ...article },
    ...traduction,
  };
  const el = await CorpsActualite2027({ t: t as never, slug: "ai-act", maintenant });
  return renderToStaticMarkup(el).replace(/<!-- -->/g, "");
}

describe("brève 2027 : protections", () => {
  it("un seul h1, en-tête de la brève, ni <main> ni pastille de niveau interne", async () => {
    const s = await rendre();
    expect(s.match(/<h1\b/g)).toHaveLength(1);
    expect(s).toContain('class="p27-sec p27-sec--peche ac-top"');
    expect(s).not.toContain("<main");
    expect(s).not.toMatch(/non indexée|Actualité vérifiée|Archive</);
  });

  it("dates : en toutes lettres avec dateTime ISO ; sans publication, aucune date", async () => {
    const s = await rendre({}, { updatedAt: new Date("2026-12-16T09:00:00Z") });
    expect(s).toContain('<time dateTime="2026-12-15T09:00:00.000Z">15 décembre 2026</time>');
    expect(s).toContain("Mis à jour le");
    const sans = await rendre({ publishedAt: null });
    expect(sans).not.toContain("Publié le");
    expect(sans).not.toContain("<time");
  });

  it("source d'origine : lien sortant sûr ; sans source, aucun encadré", async () => {
    expect(await rendre()).toMatch(
      /<a href="https:\/\/eur-lex[^"]*" target="_blank" rel="noopener noreferrer">Lire la source d’origine/,
    );
    expect(await rendre({ newsSourceName: null })).not.toContain("Lire la source d’origine");
  });

  it("sans photo : illustration de rubrique ; photo Unsplash : crédit complet, sinon pas montrée", async () => {
    expect(await rendre()).toContain("/api/og/article/generale");
    const photo = {
      featuredImage: "https://images.unsplash.com/photo-1",
      featuredImagePhotographerName: "Jeanne Photo",
      featuredImagePhotographerUrl: "https://unsplash.com/@jeanne",
    };
    const s = await rendre(photo);
    expect(s).toContain("<figcaption>");
    expect(s).toContain("Jeanne Photo");
    expect(s).toContain("Unsplash</a>");
    const sansCredit = await rendre({ ...photo, featuredImagePhotographerName: null });
    expect(sansCredit).not.toContain("images.unsplash.com");
  });

  it("corps en texte plat : paragraphes", async () => {
    const s = await rendre({}, { body: "Un.\n\nDeux.", bodyText: "Un.\n\nDeux." });
    expect(s).toContain("<p>Un.</p>");
    expect(s).toContain("<p>Deux.</p>");
  });
});

describe("« En bref » monte dans la carte « L’essentiel »", () => {
  const liste = "<ul><li>Un<ul><li>sous-point</li></ul></li><li>Deux</li></ul>";

  it("une seule carte, sans intitulé « En bref » ni encart dans l'encart", async () => {
    const s = await rendre(
      { keyTakeaway: "Point clé." },
      {
        body: `<aside class="callout callout-note ax-bref"><p class="callout-label">En bref</p>${liste}</aside><p>Suite.</p>`,
      },
    );
    expect(s.match(/L’essentiel/g)).toHaveLength(1);
    expect(s).not.toContain("En bref");
    expect(s).not.toContain('<aside class="callout');
    expect(s).toContain(`<p>Point clé.</p><div>${liste}</div></section>`);
    expect(s).toContain("<p>Suite.</p>");
  });

  it("sans point clé ni « En bref » : pas de carte", async () => {
    expect(await rendre()).not.toContain("L’essentiel");
  });

  it("motif absent ou sans liste : HTML inchangé", () => {
    for (const h of [
      "<p>Corps.</p><ul><li>a</li></ul>",
      "<p>En bref</p><p>Pas de liste.</p><ul><li>a</li></ul>",
      "<p>En bref, voici.</p><ul><li>a</li></ul>",
      "<p>En bref</p>",
      "<p>En bref</p><ul><li>jamais fermée</li>",
    ]) {
      expect(extraireEnBref(h), h).toEqual({ bloc: null, html: h });
    }
  });
});

describe("blocs et encarts partenaires", () => {
  const para = (k: number, n: number) =>
    `<p>${Array.from({ length: n }, (_, i) => `mot${(i + k) % 97}`).join(" ")}</p>`;
  const corps = (n: number) =>
    para(0, 40) +
    Array.from({ length: 5 }, (_, k) => `<h2>Section ${k + 1}</h2>${para(k + 1, n)}`).join("");
  const long = corps(250);
  const sansStyles = (h: string) => h.replace(/<style[\s\S]*?<\/style>/g, "");
  const n = (h: string, motif: RegExp) => (h.match(motif) ?? []).length;
  const jsonLd = (h: string) => h.match(/<script type="application\/ld\+json"[\s\S]*?<\/script>/g);
  const page = (body: string, maintenant?: Date) =>
    rendre({}, { body, bodyText: body.replace(/<[^>]*>/g, " ") }, maintenant);

  it("carte de fin unique, un Systeme.io dans le texte, rien en colonne, une ancre, une feuille", async () => {
    const h = await page(long);
    const s = sansStyles(h);
    expect(n(s, /class="pa-fin"/g)).toBe(1);
    expect(n(s, /class="sy-enc"/g)).toBe(1);
    expect(n(s, /class="pa-encart"/g)).toBe(0);
    expect(n(s, /id="offres-parrainage"/g)).toBe(1);
    expect(n(h, /data-feuille="\/refonte\/pages\/partenaires\.css"/g)).toBe(1);
    expect(s.indexOf("sy-enc")).toBeGreaterThan(s.indexOf("Section 1"));
    expect(s.indexOf("sy-enc")).toBeLessThan(s.indexOf("pa-fin"));
    expect(s.indexOf("pa-fin")).toBeLessThan(s.indexOf("Rédaction."));
    expect(s).not.toMatch(/sy-enc[\s\S]{0,40}ac-action--milieu/);
    const colonne = /<aside class="ac-aside"[\s\S]*?<\/aside>/.exec(s)?.[0] ?? "";
    expect(colonne).toContain('class="ac-action"');
    expect(colonne).not.toMatch(/sy-enc|pa-encart|pa-fin/);
    for (const a of s.match(/<a\b[^>]*rel="sponsored[^>]*>/g) ?? [])
      expect(a).toContain('rel="sponsored nofollow noopener"');
    expect(n(s, /class="ac-action ac-action--milieu"/g)).toBe(1);
    expect(n(s, /class="ac-cle"/g)).toBe(0);
  });

  it("texte court : Systeme.io après « À lire aussi », omis si ce bloc est vide", async () => {
    expect(sansStyles(await page(corps(20)))).not.toContain("sy-enc");
    voisins.prev = { href: "/fr/actualites/avant", title: "Avant" };
    const s = sansStyles(await page(corps(20)));
    voisins.prev = null;
    expect(n(s, /class="sy-enc"/g)).toBe(1);
    expect(s.indexOf("sy-enc")).toBeGreaterThan(s.indexOf('id="lire-aussi"'));
    expect(s.indexOf("sy-enc")).toBeLessThan(s.indexOf('id="appel-final"'));
  });

  it("JSON-LD identique avec et sans encarts ; off : aucun encart", async () => {
    const avec = jsonLd(await page(long));
    vi.stubEnv("PARRAINAGE_BLOC", "off");
    const sans = await page(long);
    vi.unstubAllEnvs();
    expect(jsonLd(sans)).toEqual(avec);
    expect(sansStyles(sans)).not.toMatch(/sy-enc|pa-encart|pa-fin|Systeme\.io/);
  });

  it("primes présentes au 17/02/2027, absentes au 18/02/2027", async () => {
    expect(await page(long, new Date("2027-02-17T12:00:00Z"))).toContain('class="pa-prime"');
    expect(await page(long, new Date("2027-02-18T12:00:00Z"))).not.toContain('class="pa-prime"');
  });

  it("aucun mot du corps en base n'est perdu", async () => {
    const mots = sansStyles(await page(long))
      .replace(/<script[\s\S]*?<\/script>/g, " ")
      .replace(/<[^>]*>/g, " ")
      .split(/\s+/);
    let i = 0;
    for (const mot of long
      .replace(/<[^>]*>/g, " ")
      .split(/\s+/)
      .filter(Boolean)) {
      i = mots.indexOf(mot, i) + 1;
      expect(i, mot).toBeGreaterThan(0);
    }
  });
});

describe("sources citées à adresse brute", () => {
  const source = (title: string, publisher: string | null) => ({
    externalReference: {
      url: "https://www.insee.fr/fr/statistiques/1",
      title,
      publisher,
      publishedAt: null,
    },
  });
  const boite = (s: string) => /<b>Sources citées<\/b><ul>([\s\S]*?)<\/ul>/.exec(s)?.[1] ?? "";

  it("éditeur, sinon domaine sans www ; le lien reste complet", async () => {
    citations.liste = [source("https://www.insee.fr/fr/statistiques/1", "Insee")];
    expect(boite(await rendre())).toContain('statistiques/1" target="_blank"');
    expect(boite(await rendre())).toContain(">Insee</a>");
    citations.liste = [source("https://www.insee.fr/fr/statistiques/1", null)];
    expect(boite(await rendre())).toContain(">insee.fr</a>");
    citations.liste = [source("Insee Première", "Insee")];
    expect(boite(await rendre())).toContain(">Insee Première</a>");
    citations.liste = [];
  });
});

describe("l'ancien gabarit d'actualité ne revient pas", () => {
  const fichiers = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory()
        ? fichiers(join(dir, e.name))
        : /\.(tsx?|css)$/.test(e.name)
          ? [join(dir, e.name)]
          : [],
    );

  it("aucun fichier de src n'importe GabaritActualite", () => {
    const fautifs = fichiers("src").filter((f) =>
      /(?:from\s+|import\(\s*)["'][^"']*GabaritActualite["']/.test(readFileSync(f, "utf8")),
    );
    expect(fautifs).toEqual([]);
    expect(existsSync("src/components/article-v2/gabarits/GabaritActualite.tsx")).toBe(false);
  });
});
