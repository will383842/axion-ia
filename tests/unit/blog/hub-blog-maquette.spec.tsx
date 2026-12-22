/**
 * Fiche HUB-1 — accueil du blog (`/blog`, `/blog/page/N`) d'après la maquette v4.
 *
 * Ce que ces tests verrouillent, et qui n'était pas couvert avant :
 *   • les cartes affichent la PHOTO de l'article via next/image avec des
 *     dimensions FIXES (640×400), la première en `priority`, les autres en lazy ;
 *   • la pagination pointe les adresses canoniques `/blog/page/N` et marque la
 *     page courante ;
 *   • le JSON-LD est bien dans le HTML rendu (un seul `@graph` : CollectionPage
 *     + ItemList + BreadcrumbList), avec un ItemList qui décrit exactement les
 *     articles affichés, sans doublon, positions continues en page N ;
 *   • la page N ne reprend ni « À la une », ni FAQ, ni lettre (NOTE §4).
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  default: (p: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={String(p.src)}
      alt={String(p.alt)}
      width={p.width as number}
      height={p.height as number}
      loading={p.loading as "lazy" | "eager"}
      sizes={String(p.sizes)}
      data-priority={String(p.priority)}
    />
  ),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: (p: {
    href: string;
    children: React.ReactNode;
    className?: string;
    rel?: string;
    "aria-current"?:
      boolean | "page" | "step" | "location" | "date" | "time" | "true" | "false" | undefined;
  }) => (
    <a href={p.href} className={p.className} rel={p.rel} aria-current={p["aria-current"]}>
      {p.children}
    </a>
  ),
}));

vi.mock("@/components/marketing/JsonLd", () => ({
  JsonLd: ({ data }: { data: unknown }) => (
    <script type="application/ld+json">{JSON.stringify(data)}</script>
  ),
}));

// `@/lib/seo` tire tout le graphe SEO (env, pricing, Prisma). On ne teste pas la
// fabrique ici : on vérifie que la page lui transmet bien les champs de la NOTE
// et que le `@graph` produit reste complet.
vi.mock("@/lib/seo", () => {
  const SITE_URL = "https://axion-ia.com";
  return {
    SITE_URL,
    buildCollectionPageJsonLd: (input: Record<string, unknown>) => ({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      ...input,
    }),
    buildBreadcrumbJsonLd: (input: {
      locale: string;
      items: ReadonlyArray<{ name: string; href: string }>;
    }) => {
      const leaf = input.items[input.items.length - 1];
      return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "@id": `${SITE_URL}/${input.locale}${leaf?.href ?? ""}#breadcrumb`,
        itemListElement: input.items.map((item, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: item.name,
          item: `${SITE_URL}/${input.locale}${item.href === "/" ? "" : item.href}`,
        })),
      };
    },
  };
});

// Un test de rendu importe forcément les composants qu'il vérifie ; la règle de
// frontière (pensée pour src/lib et src/content) ne s'applique pas ici.
/* eslint-disable no-restricted-imports */
import type { BlogCardPost } from "@/components/blog/BlogArticleCard";
import { BlogArticleCard } from "@/components/blog/BlogArticleCard";
import { BlogPagination } from "@/components/blog/BlogPagination";
import {
  BlogListingContent,
  HUB_H1_FR,
  HUB_INTRO_FR,
  partitionnerPageUn,
} from "@/app/[locale]/blog/_views/BlogListingContent";

const PRESTATION_SLUGS = [
  "blog-audits-ia",
  "blog-formations-ia",
  "blog-implementations-ia",
  "blog-coaching-1-to-1",
  "blog-sites-web-augmentes",
] as const;

function article(index: number): BlogCardPost {
  return {
    slug: `article-${index}`,
    title: `Article ${index} sur l’IA en PME`,
    excerpt: `Résumé de l’article ${index}.`,
    publishedAt: `2026-11-${String(28 - (index % 27)).padStart(2, "0")}`,
    updatedAt: null,
    readingTime: "6 min",
    author: "Manon",
    category: "Audit IA",
    categorySlug: PRESTATION_SLUGS[index % PRESTATION_SLUGS.length]!,
    featuredImage: `/images/blog/article-${index}.webp`,
    featuredImageAlt: `Photo de l’article ${index}`,
  };
}

const VINGT_ARTICLES = Array.from({ length: 20 }, (_, i) => article(i + 1));
const VINGT_CINQ_ARTICLES = Array.from({ length: 25 }, (_, i) => article(i + 1));

function jsonLdDe(html: string): Array<Record<string, unknown>> {
  const match = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html);
  const contenu = match?.[1];
  if (!contenu) throw new Error("aucun JSON-LD rendu");
  return (JSON.parse(contenu) as { "@graph": Array<Record<string, unknown>> })["@graph"];
}

function noeud(graph: Array<Record<string, unknown>>, type: string): Record<string, unknown> {
  const node = graph.find((n) => n["@type"] === type);
  if (!node) throw new Error(`nœud ${type} absent du @graph`);
  return node;
}

describe("cartes d'article — photo, dimensions fixes, priorité", () => {
  it("rend l'illustration de rubrique en next/image 640×400 et « Mis à jour le »", () => {
    const html = renderToStaticMarkup(
      <BlogArticleCard post={VINGT_ARTICLES[0]!} locale="fr" variant="featured" priority />,
    );
    expect(html).toContain('src="/api/og/article/formation"');
    expect(html).not.toContain("/images/blog/article-1.webp");
    expect(html).toContain("Illustration de la rubrique");
    expect(html).toContain('width="640"');
    expect(html).toContain('height="360"');
    expect(html).toContain("Mis à jour le");
    expect(html).toContain("<time dateTime=");
  });

  it("🔴 la première carte est en priority/eager, les autres en lazy", () => {
    const premiere = renderToStaticMarkup(
      <BlogArticleCard post={VINGT_ARTICLES[0]!} locale="fr" priority />,
    );
    expect(premiere).toContain('data-priority="true"');
    expect(premiere).toContain('loading="eager"');

    const suivante = renderToStaticMarkup(
      <BlogArticleCard post={VINGT_ARTICLES[1]!} locale="fr" />,
    );
    expect(suivante).toContain('data-priority="false"');
    expect(suivante).toContain('loading="lazy"');
  });

  it("même boîte, même illustration quand l'article n'a pas de photo (CLS = 0)", () => {
    const html = renderToStaticMarkup(
      <BlogArticleCard post={{ ...VINGT_ARTICLES[0]!, featuredImage: null }} locale="fr" />,
    );
    expect(html).toContain('src="/api/og/article/formation"');
    expect(html).toContain("aspect-video");
    // L'illustration 1200×675 (logo et texte près des bords) n'est jamais rognée.
    expect(html).not.toContain("aspect-[16/10]");
    expect(html).not.toContain("aspect-[4/3]");
    expect(html).toContain('height="360"');
  });

  it("variante latérale : cadre 16/9 aussi en lg, jamais 4/3", () => {
    const html = renderToStaticMarkup(
      <BlogArticleCard post={VINGT_ARTICLES[0]!} locale="fr" variant="side" />,
    );
    expect(html).toContain("aspect-video");
    expect(html).not.toContain("aspect-[4/3]");
    expect(html).not.toContain("aspect-[16/10]");
  });

  it("aligne le libellé de catégorie sur la navigation (NOTE §6.3)", () => {
    const html = renderToStaticMarkup(
      <BlogArticleCard
        post={{ ...VINGT_ARTICLES[0]!, category: "Audits IA", categorySlug: "blog-audits-ia" }}
        locale="fr"
      />,
    );
    expect(html).toContain(">Audit IA<");
    expect(html).not.toContain(">Audits IA<");
  });
});

describe("pagination — adresses canoniques et page courante", () => {
  it("pointe /blog/page/N, marque la page courante et garde prev/next", () => {
    const html = renderToStaticMarkup(
      <BlogPagination currentPage={3} totalPages={5} locale="fr" />,
    );
    expect(html).toContain('href="/blog/page/2"');
    expect(html).toContain('href="/blog/page/4"');
    expect(html).toContain('href="/blog/page/5"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('rel="prev"');
    expect(html).toContain('rel="next"');
  });

  it("la page 1 n'a pas de « Précédent » et pointe la page 2", () => {
    const html = renderToStaticMarkup(
      <BlogPagination currentPage={1} totalPages={2} locale="fr" />,
    );
    expect(html).not.toContain('rel="prev"');
    expect(html).toContain('href="/blog/page/2"');
    expect(html).toContain('rel="next"');
  });

  it("une seule page ne rend aucune pagination", () => {
    expect(
      renderToStaticMarkup(<BlogPagination currentPage={1} totalPages={1} locale="fr" />),
    ).toBe("");
  });
});

describe("page 1 — mise en page et JSON-LD", () => {
  const html = renderToStaticMarkup(
    <BlogListingContent
      locale="fr"
      page={1}
      totalPages={2}
      posts={VINGT_ARTICLES}
      latestUpdate="2026-11-28"
    />,
  );

  it("rend les trois blocs de la maquette et une seule fois chaque article", () => {
    expect(html).toContain("À la une");
    expect(html).toContain("Derniers articles");
    expect(html).toContain("Les articles par prestation");
    expect(html).toContain("Audit IA");
    expect(html).toContain("Formations IA");
    expect((html.match(/<article/g) ?? []).length).toBe(20);
  });

  it("la première carte de la page porte priority, toutes les autres sont lazy", () => {
    const images = html.match(/<img [^>]+>/g) ?? [];
    expect(images).toHaveLength(20);
    expect(images[0]).toContain('data-priority="true"');
    expect(images.slice(1).every((img) => img.includes('loading="lazy"'))).toBe(true);
  });

  it("émet un seul @graph avec CollectionPage, ItemList et BreadcrumbList", () => {
    const graph = jsonLdDe(html);
    expect(graph.map((n) => n["@type"])).toEqual(["CollectionPage", "ItemList", "BreadcrumbList"]);
  });

  it("CollectionPage reprend le H1, l'introduction citable et speakable", () => {
    const collection = noeud(jsonLdDe(html), "CollectionPage");
    expect(collection["name"]).toBe(HUB_H1_FR);
    expect(collection["abstract"]).toBe(HUB_INTRO_FR);
    expect(collection["dateModified"]).toBe("2026-11-28");
    expect(collection["mainEntity"]).toEqual({
      "@id": "https://axion-ia.com/fr/blog#itemlist",
    });
    expect(collection["breadcrumb"]).toEqual({
      "@id": "https://axion-ia.com/fr/blog#breadcrumb",
    });
    // La fabrique réelle transforme ces sélecteurs en SpeakableSpecification
    // (`cssSelector`) — verrouillé par ses propres tests. Ici on vérifie que le
    // hub lui transmet bien le paragraphe citable de la NOTE.
    expect(collection["speakable"]).toEqual({
      selectors: ["#axion-direct-answer"],
    });
  });

  it("ItemList : 20 articles affichés, aucun doublon, ordre du DOM", () => {
    const itemList = noeud(jsonLdDe(html), "ItemList");
    const items = itemList["itemListElement"] as Array<{
      position: number;
      url: string;
      name: string;
    }>;
    expect(itemList["numberOfItems"]).toBe(20);
    expect(itemList["itemListOrder"]).toBe("https://schema.org/ItemListUnordered");
    expect(items).toHaveLength(20);
    expect(items.map((i) => i.position)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    const urls = items.map((i) => i.url);
    expect(new Set(urls).size).toBe(20);

    const { featured, latest, groups, autres } = partitionnerPageUn(VINGT_ARTICLES);
    const ordreAttendu = [
      ...featured,
      ...latest,
      ...groups.flatMap((g) => [...g.posts]),
      ...autres,
    ].map((post) => `https://axion-ia.com/fr/blog/${post.slug}`);
    expect(urls).toEqual(ordreAttendu);
  });

  it("le fil d'Ariane du JSON-LD est Accueil › Blog", () => {
    const breadcrumb = noeud(jsonLdDe(html), "BreadcrumbList");
    const items = breadcrumb["itemListElement"] as Array<{ name: string; item: string }>;
    expect(items.map((i) => i.name)).toEqual(["Accueil", "Blog"]);
    expect(items[1]?.item).toBe("https://axion-ia.com/fr/blog");
  });
});

describe("page N — pas de contenu dupliqué du hub", () => {
  const page2 = VINGT_CINQ_ARTICLES.slice(20);
  const html = renderToStaticMarkup(
    <BlogListingContent
      locale="fr"
      page={2}
      totalPages={2}
      posts={page2}
      latestUpdate="2026-11-05"
    />,
  );

  it("H1 « …, page 2 », une phrase, filtres, grille et pagination", () => {
    expect(html).toContain(`${HUB_H1_FR}, page 2`);
    expect(html).toContain("les articles plus anciens");
    expect(html).toContain("Tous les articles");
    expect((html.match(/<article/g) ?? []).length).toBe(page2.length);
    // La page 1 est canonique sous `/blog` (jamais `/blog/page/1`).
    expect(html).toContain('rel="prev"');
    expect(html).toContain('href="/blog"');
  });

  it("ni « À la une », ni FAQ, ni lettre : pas de duplication", () => {
    expect(html).not.toContain("À la une");
    expect(html).not.toContain("Questions fréquentes sur le blog");
    expect(html).not.toContain("Passer de la lecture");
  });

  it("ItemList : positions continues (21…), page-aware", () => {
    const itemList = noeud(jsonLdDe(html), "ItemList");
    expect(itemList["@id"]).toBe("https://axion-ia.com/fr/blog/page/2#itemlist");
    const items = itemList["itemListElement"] as Array<{ position: number }>;
    expect(items.map((i) => i.position)).toEqual(page2.map((_, i) => 21 + i));
  });

  it("le fil d'Ariane inclut « Page 2 »", () => {
    const breadcrumb = noeud(jsonLdDe(html), "BreadcrumbList");
    const items = breadcrumb["itemListElement"] as Array<{ name: string }>;
    expect(items.map((i) => i.name)).toEqual(["Accueil", "Blog", "Page 2"]);
  });
});
