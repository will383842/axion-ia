/** Guide 2027 : blocs du modèle (action, sommaire, bandeaux d'étape) et encarts partenaires. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const voisins = vi.hoisted(() => ({
  liees: [] as { slug: string; title: string; type: string }[],
}));
vi.mock("@/i18n/navigation", () => ({
  getPathname: ({ href, locale }: { href: string; locale: string }) => `/${locale}${href}`,
}));
vi.mock("@/server/content-gen/links/related-articles", () => ({
  findRelatedArticles: async () => voisins.liees,
  segmentForArticleType: (t: string) => t,
}));
vi.mock("@/server/content-gen/blog/loader", () => ({
  loadAdjacentArticlesByType: async () => ({ prev: null, next: null }),
  loadPeopleAlsoAsk: async () => [],
}));
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({ InfographiesDeLaPage: () => null }));
vi.mock("@/components/sections/LiensCommerciaux", () => ({ LiensCommerciaux: () => null }));
vi.mock("@/components/content-gen/ArticleNewsletterInline", () => ({
  ArticleNewsletterInline: () => null,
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

import { CorpsGuide2027 } from "@/app/[locale]/guides/[slug]/_v2027/Corps";

const para = (k: number, n = 200) =>
  `<p>${Array.from({ length: n }, (_, i) => `mot${(i + k) % 97}`).join(" ")}</p>`;
const HTML =
  para(0) + Array.from({ length: 6 }, (_, k) => `<h2>Section ${k + 1}</h2>${para(k + 1)}`).join("");
const ETAPES = Array.from({ length: 6 }, (_, k) => ({
  position: k + 1,
  name: `Étape nommée ${k + 1}`,
  text: `Texte de l'étape ${k + 1}. ${"Détail utile. ".repeat(40)}`,
}));
const GUIDE = {
  title: "Un guide",
  excerpt: "Chapô.",
  body: HTML,
  tier: "tier_1_indexable" as const,
  publishedAt: new Date("2026-12-01T09:00:00Z"),
  updatedAt: new Date("2026-12-01T09:00:00Z"),
  readingTimeMinutes: 6,
  steps: [] as typeof ETAPES,
  hasStructuredSteps: false,
  faqItems: [],
  citations: [{ name: "https://www.insee.fr/a", url: "https://www.insee.fr/a" }],
  featuredImage: null,
  featuredImageAlt: null,
  photographerName: null,
  photographerUrl: null,
  keyTakeaway: "Commencer petit.",
  expertQuote: null,
};

const rendre = async (
  g: Partial<typeof GUIDE> = {},
  maintenant = new Date("2026-12-31T12:00:00Z"),
) =>
  renderToStaticMarkup(
    await CorpsGuide2027({ guide: { ...GUIDE, ...g } as never, slug: "g", maintenant }),
  ).replace(/<!-- -->/g, "");
const sansStyles = (h: string) => h.replace(/<style[\s\S]*?<\/style>/g, "");
const n = (h: string, motif: RegExp) => (h.match(motif) ?? []).length;
const jsonLd = (h: string) => h.match(/<script type="application\/ld\+json"[\s\S]*?<\/script>/g);
const texte = (h: string) =>
  sansStyles(h)
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]*>/g, " ");

afterEach(() => {
  vi.unstubAllEnvs();
  voisins.liees = [];
});

describe.each([
  ["HTML", {}],
  ["en étapes", { steps: ETAPES, hasStructuredSteps: true, body: "Corps." }],
])("guide %s : blocs et encarts", (_nom, g) => {
  it("carte de fin unique, un Systeme.io au plus, rien en colonne, une ancre, une feuille", async () => {
    const h = await rendre(g);
    const s = sansStyles(h);
    expect(n(s, /class="pa-fin"/g)).toBe(1);
    expect(n(s, /class="sy-enc"/g)).toBeLessThanOrEqual(1);
    expect(n(s, /id="offres-parrainage"/g)).toBe(1);
    expect(n(h, /data-feuille="\/refonte\/pages\/partenaires\.css"/g)).toBe(1);
    const colonne = /<aside class="ac-aside"[\s\S]*?<\/aside>/.exec(s)?.[0] ?? "";
    expect(colonne).toContain('class="ac-action"');
    expect(colonne).not.toMatch(/sy-enc|pa-encart|pa-fin/);
    const liens = s.match(/<a\b[^>]*rel="sponsored[^>]*>/g) ?? [];
    expect(liens.length).toBeGreaterThanOrEqual(2);
    for (const a of liens) expect(a).toContain('rel="sponsored nofollow noopener"');
    expect(n(s, /class="ac-action ac-action--milieu"/g)).toBe(2);
  });

  it("JSON-LD identique avec et sans encarts ; off : aucun encart", async () => {
    const avec = jsonLd(await rendre(g));
    vi.stubEnv("PARRAINAGE_BLOC", "off");
    const sans = await rendre(g);
    expect(jsonLd(sans)).toEqual(avec);
    expect(sansStyles(sans)).not.toMatch(/sy-enc|pa-encart|pa-fin|Systeme\.io/);
  });

  it("primes présentes au 17/02/2027, absentes au 18/02/2027", async () => {
    const avant = sansStyles(await rendre(g, new Date("2027-02-17T12:00:00Z")));
    const apres = sansStyles(await rendre(g, new Date("2027-02-18T12:00:00Z")));
    expect(avant).toContain('class="pa-prime"');
    expect(apres).not.toContain('class="pa-prime"');
  });
});

describe("guide : contenu", () => {
  it("aucun mot du corps en base n'est perdu", async () => {
    const page = texte(await rendre()).split(/\s+/);
    let i = 0;
    for (const mot of HTML.replace(/<[^>]*>/g, " ")
      .split(/\s+/)
      .filter(Boolean)) {
      i = page.indexOf(mot, i) + 1;
      expect(i, mot).toBeGreaterThan(0);
    }
  });

  it("étapes : bandeaux « Étape n sur N », ancres gardées, liste d'un seul tenant", async () => {
    const s = sansStyles(await rendre({ steps: ETAPES, hasStructuredSteps: true, body: "Corps." }));
    expect(s).toContain("Étape 3 sur 6");
    for (const e of ETAPES) expect(s).toContain(`id="step-${e.position}"`);
    expect(n(s, /<ol class="gg-etapes"/g)).toBe(1);
    const liste = /<ol class="gg-etapes"[\s\S]*?<\/ol>/.exec(s)?.[0] ?? "";
    expect(liste).not.toMatch(/sy-enc|pa-encart|pa-fin/);
  });

  it("source à adresse brute nommée ; sommaire replié au téléphone avant les sources", async () => {
    const s = sansStyles(await rendre());
    expect(s).toContain(">insee.fr</a>");
    expect(s).toContain('<details class="ac-som ac-som-tel">');
    const colonne = /<aside class="ac-aside"[\s\S]*?<\/aside>/.exec(s)?.[0] ?? "";
    expect(colonne.indexOf('class="ac-som"')).toBeLessThan(colonne.indexOf("Sources citées"));
  });
});

describe("guide : place de Systeme.io, jamais avant le début du texte", () => {
  const ENETAPES = { steps: ETAPES, hasStructuredSteps: true, body: "Corps." };

  it("guide généré qui commence par un titre : après la première section au plus tôt", async () => {
    const s = sansStyles(await rendre({ body: HTML.slice(para(0).length) }));
    expect(s.indexOf('class="sy-enc"')).toBeGreaterThan(s.indexOf("Section 1</h2>"));
  });

  it("guide à étapes : après « À lire aussi », jamais avant la liste", async () => {
    voisins.liees = [{ slug: "a", title: "Autre", type: "blog" }];
    const s = sansStyles(await rendre(ENETAPES));
    expect(n(s, /class="sy-enc"/g)).toBe(1);
    expect(s.indexOf('class="sy-enc"')).toBeGreaterThan(s.indexOf('id="t-lire-aussi"'));
  });

  it("guide à étapes : après la liste si 900 px suivent avant la carte de fin", async () => {
    const expertQuote = { name: "A B", title: null, text: "Un avis détaillé. ".repeat(200) };
    const s = sansStyles(await rendre({ ...ENETAPES, expertQuote } as never));
    const place = s.indexOf('class="sy-enc"');
    expect(place).toBeGreaterThan(s.indexOf('id="step-6"'));
    expect(place).toBeLessThan(s.indexOf('class="pa-fin"'));
  });

  it("guide à étapes sans « À lire aussi » : aucun Systeme.io", async () => {
    expect(sansStyles(await rendre(ENETAPES))).not.toContain('class="sy-enc"');
  });
});

describe("guide : numéros de titres et tableaux", () => {
  const corps = (titres: string[]) =>
    para(0) + titres.map((t, k) => `<h2>${t}</h2>${para(k + 1)}`).join("");

  it("titres « Étape n : … » : bandeaux « Étape n sur N », aucun numéro ajouté, ancres gardées", async () => {
    const titres = ["Étape 1 : cadrer", "Étape 2 : essayer", "Étape 3 : garder", "Ensuite"];
    const s = sansStyles(await rendre({ body: corps(titres) }));
    expect(s).toContain('<p class="ac-etape">Étape 3 sur 3</p>');
    expect(n(s, /class="ac-etape"/g)).toBe(3);
    expect(s).toContain("ac-texte ac-texte--sans-num");
    for (const t of titres) expect(s).toContain(`${t}</h2>`);
    expect(n(s, /<h2 id="/g)).toBeGreaterThanOrEqual(4);
  });

  it("un seul titre « 1. … » : aucun titre numéroté ; aucun : tous numérotés", async () => {
    const avec = sansStyles(await rendre({ body: corps(["1. Le cadrage", "La suite", "Fin"]) }));
    expect(avec).toContain("ac-texte--sans-num");
    expect(avec).not.toContain('class="ac-etape"');
    expect(sansStyles(await rendre())).not.toContain("ac-texte--sans-num");
  });

  it("tableau : région focalisable et nommée, texte inchangé", async () => {
    const table = "<table><tbody><tr><td>Colonne</td></tr></tbody></table>";
    const s = sansStyles(await rendre({ body: `${HTML}${table}` }));
    const region =
      /<div class="table-scroll" role="region" tabindex="0" aria-labelledby="([^"]+)">/;
    const id = region.exec(s)?.[1];
    expect(id).toBeDefined();
    expect(s).toContain(`id="${id}">Tableau</caption>`);
    expect(s).toContain("<td>Colonne</td>");
  });
});
