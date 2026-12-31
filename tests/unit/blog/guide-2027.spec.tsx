/** Guide 2027 : blocs du modèle (action, sommaire, bandeaux d'étape) et encarts partenaires. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  getPathname: ({ href, locale }: { href: string; locale: string }) => `/${locale}${href}`,
}));
vi.mock("@/server/content-gen/links/related-articles", () => ({
  findRelatedArticles: async () => [],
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

afterEach(() => vi.unstubAllEnvs());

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
