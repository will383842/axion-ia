/**
 * Fiche M-T1a — tests gardiens des gabarits d'articles v2.
 *
 * Même article rendu par les huit gabarits : on garde ce qui doit rester vrai quel que soit le
 * gabarit (structure, titres, données structurées). Ces tests rougissent si un gabarit cesse
 * de porter son `data-gabarit`, émet deux `h1`, saute un niveau de titre, ou publie un JSON-LD
 * invalide ou en double.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => {
  const fichiers = [
    "commun",
    "analyse",
    "guide",
    "comparatif",
    "selection",
    "cas",
    "definition",
    "faq",
    "chiffres",
  ];
  const sources: Record<string, unknown> = {};
  for (const f of fichiers) {
    sources[`articleGabarits.${f}`] = JSON.parse(
      readFileSync(`src/messages/gabarits/${f}.fr.json`, "utf8"),
    );
  }
  const chercher = (ns: string, k: string): unknown => {
    const base = Object.keys(sources).find((b) => ns === b || ns.startsWith(`${b}.`));
    if (!base) return undefined;
    const reste = ns.slice(base.length).split(".").filter(Boolean);
    return [...reste, ...k.split(".")].reduce<unknown>(
      (o, c) => (o as Record<string, unknown> | undefined)?.[c],
      sources[base],
    );
  };
  const fabrique = (ns: string) =>
    Object.assign(
      (k: string, vars?: Record<string, unknown>) => {
        const v = chercher(ns, k);
        return typeof v === "string"
          ? v.replace(/\{(\w+)\}/g, (_, n) => String(vars?.[n] ?? ""))
          : k;
      },
      { raw: (k: string) => chercher(ns, k), rich: (k: string) => k },
    );
  return { useTranslations: (ns: string) => fabrique(ns ?? "") };
});
vi.mock("next/image", () => ({
  default: (p: { alt: string; src: string }) => <img alt={p.alt} src={p.src} />,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: (p: { href: string; className?: string; children: React.ReactNode }) => (
    <a href={p.href} className={p.className}>
      {p.children}
    </a>
  ),
}));
vi.mock("@/components/seo/ArticleTOC", () => ({ ArticleTOC: () => <nav className="sommaire" /> }));
vi.mock("@/components/article-v2/ColonneActionsConnectee", () => ({
  ColonneActionsConnectee: () => <aside aria-label="Passer à l’action" />,
}));
for (const m of [
  "@/components/nav/Breadcrumbs",
  "@/components/marketing/AnswerCard",
  "@/components/knowledge/public/AuthorByline",
  "@/components/qualiopi/QualiopiContentBadge",
  "@/components/content-gen/ArticleSources",
  "@/components/content-gen/ArticleKeyTakeaway",
  "@/components/content-gen/ArticleExpertQuote",
  "@/components/content-gen/ArticleShareBar",
  "@/components/content-gen/ArticleTransparencyBlock",
  "@/components/content-gen/ArticlePrevNext",
  "@/components/content-gen/ArticlePeopleAlsoAsk",
  "@/components/content-gen/ArticleNewsletterInline",
  "@/components/videos/EncartEnVideo",
  "@/components/suggested/SuggestedContent",
  "@/components/marketing/AiContentDisclaimer",
  "@/components/media/UnsplashCredit",
]) {
  vi.doMock(m, () => {
    const nom = m.split("/").pop()!;
    return { [nom]: () => null, aDesSourcesAffichables: () => false };
  });
}

vi.doMock("@/server/content-gen/blog/charger-releve", () => ({ chargerReleve: async () => null }));

import type { ArticleGabaritProps } from "@/components/article-v2/types";
import { GABARITS_ARTICLE } from "@/server/content-gen/blog/gabarits";

const { ArticleGabarit } = await import("@/components/article-v2/ArticleGabarit");

const PAGE_URL = "https://example.test/fr/blog/mon-article";
const CORPS =
  '<h2 id="contexte">Contexte</h2><p>Un paragraphe.</p>' +
  '<h3 id="detail">Détail</h3><p>Un autre.</p>' +
  '<h2 id="conclusion">Conclusion</h2><p>Fin.</p>';

function props(gabarit: ArticleGabaritProps["gabarit"]): ArticleGabaritProps {
  return {
    gabarit,
    view: {
      slug: "mon-article",
      title: "Former ses équipes à l'IA",
      category: "Formation",
      author: "Manon",
      publishedAt: "2026-01-02",
      updatedAt: "2026-02-03",
      readingTime: "6 min",
      featuredImage: "/photo.jpg",
      featuredImageAlt: "Une salle de formation",
      photographerName: null,
      photographerUrl: null,
      keyTakeaway: null,
      expertQuote: null,
      faqItems: [
        { question: "Combien de temps ?", answer: "<p>Deux jours.</p>" },
        { question: "Pour qui ?", answer: "<p>Les dirigeants.</p>" },
      ],
      citations: [],
    } as unknown as ArticleGabaritProps["view"],
    locale: "fr",
    html: CORPS,
    blocs: null,
    tocItems: [
      { anchor: "contexte", title: "Contexte", level: 2 },
      { anchor: "conclusion", title: "Conclusion", level: 2 },
    ],
    pageUrl: PAGE_URL,
    chapo: "Le chapô de l'article.",
    titre: { lead: "Former ses équipes", em: "à l'IA" },
    tldr: "Réponse courte.",
    filAriane: [{ href: "/blog", label: "Blog" }],
    auteurHref: "/equipe/manon",
    bylineAuteur: {
      nom: "Williams Jullin",
      slug: "williams",
      href: "/equipe/williams",
      avatarUrl: "/illustrations/home-founder-william.avif",
      linkedinUrl: "https://www.linkedin.com/in/williamsjullin/",
      bio: "Fondateur & CEO d'Axion-IA",
    },
    emettreJsonLdAuteur: false,
    sourcesVerifiees: null,
    villeAncree: null,
    precedentSuivant: { prev: null, next: null },
    questionsAssociees: [],
    suggestions: [],
    themeEncart: null,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        "@id": `${PAGE_URL}#article`,
        headline: "Former ses équipes à l'IA",
      },
    ],
  };
}

const { GabaritChiffres } = await import("@/components/article-v2/gabarits/GabaritChiffres");

/** `chiffres` est un composant asynchrone (relevé lu en base) : on l'attend avant de le rendre. */
async function rendreAsync(g: ArticleGabaritProps["gabarit"]): Promise<string> {
  if (g === "chiffres") return renderToStaticMarkup(await GabaritChiffres(props(g)));
  return renderToStaticMarkup(<ArticleGabarit {...props(g)} />);
}

const RENDUS = Object.fromEntries(
  await Promise.all(GABARITS_ARTICLE.map(async (g) => [g, await rendreAsync(g)] as const)),
) as Record<ArticleGabaritProps["gabarit"], string>;
const rendre = (g: ArticleGabaritProps["gabarit"]) => RENDUS[g];

function noeudsJsonLd(html: string): Array<Record<string, unknown>> {
  const blocs = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>(.*?)<\/script>/gs)];
  return blocs.flatMap((m) => {
    const json: unknown = JSON.parse(m[1]!.replace(/\\u003c/g, "<"));
    const brut = Array.isArray(json) ? json : [json];
    return brut.flatMap((n: Record<string, unknown>) =>
      Array.isArray(n["@graph"]) ? (n["@graph"] as Array<Record<string, unknown>>) : [n],
    );
  });
}

const texte = (h: string) =>
  h
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

describe.each([...GABARITS_ARTICLE])("gabarit %s — structure", (gabarit) => {
  const html = rendre(gabarit);

  it("porte son propre data-gabarit, une seule fois", () => {
    expect(html.match(/data-gabarit="/g)).toHaveLength(1);
    expect(html).toContain(`data-gabarit="${gabarit}"`);
  });

  it("n'émet ni <main> (porté par le layout) ni <header>/<footer> de site", () => {
    expect(html).not.toContain("<main");
    expect(html).not.toContain("data-tone");
  });

  it("aucun JavaScript client : aucun <script> hors JSON-LD", () => {
    expect(html.match(/<script(?![^>]*application\/ld\+json)/g) ?? []).toHaveLength(0);
  });

  it("aucun identifiant HTML en double", () => {
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!);
    const doublons = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect(doublons).toEqual([]);
  });

  it("toute image porte un attribut alt", () => {
    for (const img of html.match(/<img\b[^>]*>/g) ?? []) expect(img).toMatch(/\salt="/);
  });
});

describe.each([...GABARITS_ARTICLE])("gabarit %s — titres", (gabarit) => {
  const html = rendre(gabarit);
  const titres = [...html.matchAll(/<h([1-6])\b[^>]*>(.*?)<\/h\1>/gs)].map((m) => ({
    niveau: Number(m[1]),
    texte: texte(m[2]!),
  }));

  it("un seul h1, et c'est le premier titre de la page", () => {
    expect(titres.filter((t) => t.niveau === 1)).toHaveLength(1);
    expect(titres[0]?.niveau).toBe(1);
  });

  it("le h1 reprend le titre complet (début + partie accentuée)", () => {
    expect(titres[0]!.texte).toBe("Former ses équipes à l'IA");
  });

  it("aucun saut de niveau (h1 → h3 interdit)", () => {
    let precedent = 0;
    for (const t of titres) {
      expect(t.niveau, `« ${t.texte} » après un h${precedent}`).toBeLessThanOrEqual(precedent + 1);
      precedent = t.niveau;
    }
  });

  it("aucun titre vide", () => {
    for (const t of titres) expect(t.texte, `h${t.niveau} vide`).not.toBe("");
  });
});

describe.each([...GABARITS_ARTICLE])("gabarit %s — données structurées", (gabarit) => {
  const html = rendre(gabarit);

  it("chaque bloc ld+json est un JSON valide, en schema.org", () => {
    const blocs = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>(.*?)<\/script>/gs)];
    expect(blocs.length).toBeGreaterThan(0);
    for (const b of blocs) {
      const json = JSON.parse(b[1]!.replace(/\\u003c/g, "<")) as Record<string, unknown>;
      const ctx = Array.isArray(json) ? json[0]?.["@context"] : json["@context"];
      const racine = Array.isArray(json) ? json[0] : json;
      expect(racine?.["@type"] ?? racine?.["@graph"]).toBeDefined();
      if (ctx !== undefined) expect(String(ctx)).toMatch(/^https?:\/\/schema\.org/);
    }
  });

  it("l'article est présent, une seule fois, avec son @id conservé", () => {
    const articles = noeudsJsonLd(html).filter((n) => n["@type"] === "BlogPosting");
    expect(articles).toHaveLength(1);
    expect(articles[0]!["@id"]).toBe(`${PAGE_URL}#article`);
  });

  it("au plus une FAQPage, un WebPage, et aucun BreadcrumbList (porté par <Breadcrumbs>)", () => {
    const noeuds = noeudsJsonLd(html);
    const compte = (t: string) => noeuds.filter((n) => n["@type"] === t).length;
    expect(compte("FAQPage")).toBeLessThanOrEqual(1);
    expect(compte("WebPage")).toBeLessThanOrEqual(1);
    expect(compte("BreadcrumbList")).toBe(0);
  });

  it("aucun @id déclaré deux fois", () => {
    const ids = noeudsJsonLd(html)
      .map((n) => n["@id"])
      .filter((i): i is string => typeof i === "string");
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it("ni avis, ni note, ni prix dans les données structurées", () => {
    const brut = JSON.stringify(noeudsJsonLd(html));
    expect(brut).not.toMatch(/"(aggregateRating|review|reviewRating|offers|price)"/);
  });
});

describe("couverture des gabarits", () => {
  it("les huit gabarits de l'aiguillage sont tous exercés ici", () => {
    expect([...GABARITS_ARTICLE].sort()).toEqual(
      [
        "analyse",
        "cas",
        "chiffres",
        "comparatif",
        "definition",
        "faq",
        "guide",
        "selection",
      ].sort(),
    );
  });
});
