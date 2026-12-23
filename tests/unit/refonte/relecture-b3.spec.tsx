/**
 * Correctifs de relecture du lot B3 (v2027) : les nouvelles pages ne perdent ni lien interne ni donnée structurée.
 * - guide : questions liées, glossaire, liens commerciaux, infographies, inscription (mêmes chargeurs que l'ancienne page) ;
 * - fiche galerie : niveau rubrique du fil visible ET du BreadcrumbList ;
 * - hub galerie : toute image du JSON-LD est affichée (vignette de région) ;
 * - fiche outil : lien /fr/comparaisons et mention d'absence de partenariat.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { STACK_TOOLS } from "@/content/stack-ia";
import { getStackToolByDetailSlug } from "@/content/stack-ia-details";

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    prefetch,
    children,
    className,
  }: {
    href: string;
    prefetch?: boolean;
    children: ReactNode;
    className?: string;
  }) => createElement("a", { href, className, "data-prefetch": String(prefetch) }, children),
}));
vi.mock("@/components/content-gen/ArticleNewsletterInline", () => ({
  ArticleNewsletterInline: () => createElement("aside", { "data-aeo": "newsletter" }),
}));
vi.mock("@/server/content-gen/links/related-articles", () => ({
  findRelatedArticles: async () => [],
  segmentForArticleType: () => "blog",
}));
vi.mock("@/server/content-gen/blog/loader", () => ({
  loadAdjacentArticlesByType: async () => ({ prev: null, next: null }),
  loadPeopleAlsoAsk: async () => [
    { question: "Quelle différence entre agent et chatbot ?", href: "/fr/blog/agent-chatbot" },
  ],
}));
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({
  InfographiesDeLaPage: ({ chemin }: { chemin: string }) =>
    createElement("div", { "data-infographies": chemin }),
}));

const RACINE = resolve(__dirname, "../../..");
const lire = (rel: string) => readFileSync(resolve(RACINE, rel), "utf8");

const guide = {
  slug: "guide-1",
  title: "Premiers pas avec l’IA en entreprise : le guide",
  excerpt: "Un extrait.",
  publishedAt: new Date("2026-11-10T09:00:00Z"),
  updatedAt: new Date("2026-12-15T09:00:00Z"),
  readingTimeMinutes: 6,
  featuredImage: null,
  featuredImageAlt: null,
  photographerName: null,
  photographerUrl: null,
  body: "<h2>Choisir</h2><p>Un agent IA et un chatbot, pour de l’automatisation.</p><h2>Essayer</h2><p>Sur des cas réels.</p>",
  tier: "tier_1_indexable" as const,
  steps: [],
  hasStructuredSteps: false,
  faqItems: [],
  citations: [],
  keyTakeaway: null,
  expertQuote: null,
};

describe("guide v2027 : maillage de l'ancienne page", () => {
  it("rend questions liées, liens commerciaux et inscription ; le glossaire suit le texte", async () => {
    const { CorpsGuide2027 } = await import(`@/app/[locale]/guides/[slug]/_v2027/Corps`);
    const { termesPourTexte } = await import("@/content/maillage-glossaire");
    const html = renderToStaticMarkup(
      await CorpsGuide2027({ guide: guide as never, slug: "guide-1" }),
    );
    expect(html).toContain('data-aeo="people-also-ask"');
    expect(html).toContain('href="/fr/blog/agent-chatbot"');
    expect(html).toContain('data-bloc="liens-commerciaux"');
    expect(html).toContain('data-aeo="newsletter"');
    expect(html).toContain('data-infographies="/fr/guides/guide-1"');
    const termes = termesPourTexte(`${guide.title}\n${guide.body}`);
    if (termes.length > 0) {
      expect(html).toContain('data-maillage="glossaire"');
      for (const t of termes) expect(html).toContain(`href="/fr/glossaire/${t.slug}"`);
    }
    expect(html).not.toContain("/fr/fr/");
  });
  it("la source appelle les mêmes chargeurs et composants que l'ancienne page", () => {
    const nouvelle = lire("src/app/[locale]/guides/[slug]/_v2027/Corps.tsx");
    const ancienne = lire("src/app/[locale]/guides/[slug]/page.tsx");
    for (const m of [
      "loadPeopleAlsoAsk(",
      "termesPourTexte(",
      "<InfographiesDeLaPage",
      "<LiensCommerciaux",
      "<ArticleNewsletterInline",
    ]) {
      expect(ancienne, m).toContain(m);
      expect(nouvelle, m).toContain(m);
    }
    expect(nouvelle).toContain('source="guides-fin-article"');
  });
});

describe("fiche galerie v2027 : fil avec niveau rubrique", () => {
  it("fil visible et BreadcrumbList portent la rubrique, sans /fr dans la donnée", async () => {
    const { CorpsFicheGalerie2027 } = await import(`@/app/[locale]/galerie/_v2027/CorpsFiche`);
    const html = renderToStaticMarkup(
      <CorpsFicheGalerie2027
        titre="Atelier"
        slug="atelier"
        alt="Alt"
        bref="Bref."
        legende={null}
        description={null}
        texteImage={null}
        src="/a.webp"
        srcSet={undefined}
        sizes={undefined}
        avifPath={null}
        largeur={100}
        hauteur={100}
        logo={false}
        reservee={false}
        credit="© 2026"
        attribution="© 2026"
        licence="CC BY 4.0"
        telechargerJpeg="/j"
        telechargerWebp="/w"
        details={[]}
        sujets={[]}
        etiquettes={[]}
        publieLe={null}
        misAJourLe={null}
        auteur={{ nom: "Axion IA SAS", href: null }}
        rubrique={null}
        filRubrique={{ nom: "Audit IA", href: "/galerie?module=audits" }}
        faq={[]}
        liens={[]}
        voisines={[]}
        graphe={[]}
      />,
    );
    expect(html).toContain('href="/fr/galerie?module=audits"');
    expect(html).toMatch(/<nav[^>]*Fil d&#x27;Ariane[\s\S]*Audit IA[\s\S]*Atelier/);
    expect(html).toContain('"name":"Audit IA"');
    expect((html.match(/"@type":"BreadcrumbList"/g) ?? []).length).toBe(1);
    expect(html).not.toContain("/fr/fr/");
  });
  it("la page passe le libellé du module et le même lien que l'ancien fil", () => {
    const src = lire("src/app/[locale]/galerie/[slug]/page.tsx");
    expect(src).toMatch(/filRubrique=\{[\s\S]{0,200}moduleCtx\.label[\s\S]{0,200}moduleUrl/);
  });
});

describe("hub galerie v2027 : le JSON-LD ne décrit que des images affichées", () => {
  it("la vignette de chaque région est affichée", async () => {
    const { CorpsGalerie2027 } = await import(`@/app/[locale]/galerie/_v2027/Corps`);
    const vignette = {
      id: "v1",
      filePath: "/images/paris.webp",
      module: "ville",
      width: 1200,
      height: 675,
      fileHash: "h",
      updatedAt: new Date("2026-12-10T09:00:00Z"),
      avifPath: null,
      lqipDataUri: null,
      translations: [{ slug: "paris", title: "Paris", alt: "Vue de Paris" }],
    } as never;
    const html = renderToStaticMarkup(
      <CorpsGalerie2027
        h1="Banque d’images"
        bref="Des images."
        nbImages={1}
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Banque d’images", href: "/galerie" },
        ]}
        rubriques={[]}
        images={[]}
        regions={[
          {
            nom: "Île-de-France",
            href: "/fr/galerie?module=ville&region=idf",
            villes: [{ nom: "Paris", href: "/fr/galerie/paris" }],
            vignette,
          },
        ]}
        faq={null}
        offres={[]}
        graphe={[]}
      />,
    );
    expect(html).toContain('href="/fr/galerie/paris"');
    expect(html).toContain('alt="Vue de Paris"');
  });
  it("la page transmet la vignette de chaque région dont l'image est dans le graphe", () => {
    const src = lire("src/app/[locale]/galerie/page.tsx");
    expect(src).toMatch(
      /villesParSlug\.get\(r\.vignette\)[\s\S]{0,400}\.\.\.\(vignette \? \{ vignette \}/,
    );
  });
});

describe("fiche outil v2027 : comparaisons et mention d'indépendance", () => {
  it.each(STACK_TOOLS.map((t) => t.id))("%s", async (id) => {
    const r = getStackToolByDetailSlug(id)!;
    const { CorpsOutil2027 } = await import(`@/app/[locale]/stack-ia/[tool]/_v2027/Corps`);
    const html = renderToStaticMarkup(<CorpsOutil2027 tool={r.tool} detail={r.detail} />);
    expect(html).toContain("Aucun partenariat commercial ni rémunération avec l’éditeur cité");
    const proches = html.includes('id="proches"');
    expect(html.includes('href="/fr/comparaisons"')).toBe(proches);
    expect(html).not.toContain("/fr/fr/");
  });
});
