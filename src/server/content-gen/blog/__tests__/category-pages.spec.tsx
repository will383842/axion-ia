/* eslint-disable no-restricted-imports -- test de rendu : il importe volontairement les composants de la route. */
/**
 * HUB-2 — pages de catégorie du blog.
 *
 * Verrouille ce que la maquette v4 et la NOTE-SEO-GEO-HUB demandent :
 *   • cartes d'article avec PHOTO (`width`/`height` fixes → CLS = 0), la carte
 *     « À la une » en priority, toutes les autres en lazy ;
 *   • filtre client conservé (recherche texte) ;
 *   • JSON-LD présent : CollectionPage + ItemList (`mainEntity`), fil d'Ariane
 *     référencé, `abstract` identique à l'intro speakable.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => {
    const priority = Boolean(props.priority);
    return (
      /* eslint-disable-next-line @next/next/no-img-element -- mock minimal de next/image. */
      <img
        src={String(props.src)}
        alt={String(props.alt)}
        width={Number(props.width)}
        height={Number(props.height)}
        sizes={String(props.sizes)}
        loading={priority ? "eager" : props.loading === "eager" ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        data-priority={String(priority)}
      />
    );
  },
}));

vi.mock("@/i18n/navigation", () => ({
  Link: (props: {
    href: string;
    children: React.ReactNode;
    className?: string;
    "aria-current"?: "page";
  }) => (
    <a
      href={props.href}
      {...(props.className !== undefined ? { className: props.className } : {})}
      {...(props["aria-current"] !== undefined ? { "aria-current": props["aria-current"] } : {})}
    >
      {props.children}
    </a>
  ),
}));

import { CategoryArticleCard } from "@/components/blog/CategoryArticleCard";
import { CategoryArticlesFilter } from "@/components/blog/CategoryArticlesFilter";
import {
  buildCategoryHubJsonLd,
  buildCategoryJsonLd,
} from "@/server/content-gen/blog/category-jsonld";
import { SITE_URL } from "@/lib/seo";

const lire = (relatif: string) => readFileSync(join(process.cwd(), relatif), "utf8");

const article = {
  slug: "compte-rendu-reunion-ia",
  title: "Rédiger un compte rendu de réunion avec l’IA",
  excerpt: "Six étapes concrètes et une consigne à copier.",
  publishedAt: "2026-11-23",
  readingTime: "8 min",
  author: "Manon",
  route: "blog" as const,
  featuredImage: "https://images.unsplash.com/photo-1",
  featuredImageAlt: "Une équipe relit un compte rendu sur un écran.",
};

const second = {
  ...article,
  slug: "taches-administratives-ia-pme",
  title: "10 tâches administratives qu’une PME peut confier à l’IA",
  excerpt: "Dix tâches, choisies sur trois critères.",
  featuredImage: "https://images.unsplash.com/photo-2",
  featuredImageAlt: "Bureau avec des documents.",
};

describe("CategoryArticleCard — photo et priorité", () => {
  it("rend la photo avec des dimensions fixes et un alt explicite", () => {
    const { container } = render(
      <CategoryArticleCard
        href="/blog/compte-rendu-reunion-ia"
        title={article.title}
        excerpt={article.excerpt}
        publishedAt={article.publishedAt}
        readingTime={article.readingTime}
        author={article.author}
        imageUrl={article.featuredImage}
        imageAlt={article.featuredImageAlt}
        photographerName="Jane Doe"
        photographerUrl="https://unsplash.com/@jane"
      />,
    );
    const img = container.querySelector("img");
    expect(img).not.toBeNull();
    // F122 : photo Unsplash servie depuis son URL, largeur adaptée dans l'URL, crédit en texte.
    expect(img?.getAttribute("src")).toMatch(/^https:\/\/images\.unsplash\.com\/photo-1\?.*w=800/);
    expect(container.textContent).toContain("Photo : Jane Doe sur Unsplash");
    expect(img).toHaveAttribute("alt", article.featuredImageAlt);
    expect(img).toHaveAttribute("width", "640");
    expect(img).toHaveAttribute("height", "360");
    expect(img).toHaveAttribute("loading", "lazy");
    expect(img?.getAttribute("data-priority")).toBe("false");
  });

  it("charge la carte « À la une » en priority (LCP), pas les autres", () => {
    const { container } = render(
      <CategoryArticleCard
        href="/blog/compte-rendu-reunion-ia"
        title={article.title}
        excerpt={article.excerpt}
        imageUrl={article.featuredImage}
        imageAlt={article.featuredImageAlt}
        featured
        priority
      />,
    );
    const img = container.querySelector("img");
    expect(img).toHaveAttribute("width", "1024");
    expect(img).toHaveAttribute("height", "576");
    expect(img).toHaveAttribute("loading", "eager");
    expect(img).toHaveAttribute("fetchpriority", "high");
    expect(img?.getAttribute("data-priority")).toBe("true");
  });

  it("pointe vers l'article et expose un titre de niveau 3", () => {
    render(
      <CategoryArticleCard
        href="/blog/compte-rendu-reunion-ia"
        title={article.title}
        excerpt={article.excerpt}
        imageUrl={article.featuredImage}
        imageAlt={article.featuredImageAlt}
      />,
    );
    expect(screen.getByRole("heading", { level: 3, name: article.title })).toBeTruthy();
    expect(screen.getByRole("link", { name: article.title })).toHaveAttribute(
      "href",
      "/blog/compte-rendu-reunion-ia",
    );
  });

  it("affiche un alt vide explicite quand la photo est décorative", () => {
    const { container } = render(
      <CategoryArticleCard
        href="/blog/x"
        title="Article"
        excerpt="Résumé."
        imageUrl="/photo.jpg"
      />,
    );
    expect(container.querySelector("img")).toHaveAttribute("alt", "");
  });
});

describe("CategoryArticlesFilter — filtre conservé, cartes avec photo", () => {
  it("rend une carte avec photo par article", () => {
    const { container } = render(
      <CategoryArticlesFilter isFr locale="fr" items={[article, second]} />,
    );
    expect(container.querySelectorAll("img")).toHaveLength(2);
    expect(screen.getByText(article.title)).toBeTruthy();
    expect(screen.getByText(second.title)).toBeTruthy();
    expect(screen.getByText("2 articles")).toBeTruthy();
  });

  it("filtre la liste par recherche texte", () => {
    render(<CategoryArticlesFilter isFr locale="fr" items={[article, second]} />);
    const input = screen.getByRole("searchbox", { name: "Rechercher un article" });
    fireEvent.change(input, { target: { value: "administratives" } });
    expect(screen.getByText(second.title)).toBeTruthy();
    expect(screen.queryByText(article.title)).toBeNull();
    expect(screen.getByText("1 / 2 articles")).toBeTruthy();
  });

  it("affiche un message quand aucune carte ne correspond", () => {
    render(<CategoryArticlesFilter isFr locale="fr" items={[article]} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "inexistant" } });
    expect(screen.getByText(/Aucun article ne correspond/)).toBeTruthy();
  });
});

describe("JSON-LD des pages de catégorie", () => {
  const intro = "La catégorie Implémentation IA réunit des méthodes concrètes.";

  it("émet une CollectionPage reliée à l'ItemList, au fil d'Ariane et au speakable", () => {
    const { collection, itemList } = buildCategoryJsonLd({
      locale: "fr",
      slug: "blog-implementations-ia",
      label: "Implémentation IA",
      intro,
      dateModified: "2026-11-23",
      posts: [article, second],
    });

    expect(collection["@type"]).toBe("CollectionPage");
    expect(collection.name).toBe("Implémentation IA");
    expect(collection.abstract).toBe(intro);
    expect(collection.speakable).toEqual({
      "@type": "SpeakableSpecification",
      cssSelector: ["#axion-direct-answer"],
    });
    const pageUrl = `${SITE_URL}/fr/blog/categorie/blog-implementations-ia`;
    expect(collection.mainEntity).toEqual({ "@id": `${pageUrl}#itemlist` });
    expect(collection.breadcrumb).toEqual({ "@id": `${pageUrl}#breadcrumb` });

    expect(itemList).not.toBeNull();
    expect(itemList?.["@id"]).toBe(`${pageUrl}#itemlist`);
    expect(itemList?.numberOfItems).toBe(2);
    expect(itemList?.itemListElement[0]).toMatchObject({ position: 1, name: article.title });
    expect(itemList?.itemListElement[1]).toMatchObject({ position: 2, name: second.title });
  });

  it("émet le JSON-LD du hub des catégories", () => {
    const { collection, itemList } = buildCategoryHubJsonLd({
      locale: "fr",
      name: "Toutes les thématiques",
      intro: "Le blog Axion-IA réunit ses articles en cinq catégories.",
      dateModified: "2026-11-23",
      categories: [
        { slug: "blog-audits-ia", label: "Audits IA", description: "Diagnostiquer." },
        {
          slug: "blog-formations-ia",
          label: "Formations IA",
          description: "Monter en compétence.",
        },
      ],
    });

    expect(collection["@type"]).toBe("CollectionPage");
    expect(collection.name).toBe("Toutes les thématiques");
    expect(collection.abstract).toBe("Le blog Axion-IA réunit ses articles en cinq catégories.");
    expect(itemList.numberOfItems).toBe(2);
    expect(itemList["@id"]).toBe(`${SITE_URL}/fr/blog/categorie#itemlist`);
  });

  it("les pages montent le JSON-LD et l'intro speakable dans le HTML servi", () => {
    const cat = lire("src/app/[locale]/blog/categorie/[slug]/page.tsx");
    const hub = lire("src/app/[locale]/blog/categorie/page.tsx");

    for (const source of [cat, hub]) {
      expect(source).toContain("collectionJsonLd");
      expect(source).toContain("<JsonLd data={collectionJsonLd} />");
      expect(source).toContain('id="axion-direct-answer"');
    }
    expect(cat).toContain("buildCategoryJsonLd");
    expect(cat).toContain("<JsonLd data={itemListJsonLd} />");
    expect(cat).toContain("<CategoryArticleCard");
    expect(cat).toContain("priority");
    expect(hub).toContain("buildCategoryHubJsonLd");
    expect(hub).toContain("<JsonLd data={itemListJsonLd} />");
  });

  it("les deux routes déclarent le flux RSS (NOTE §4)", () => {
    for (const file of [
      "src/app/[locale]/blog/categorie/page.tsx",
      "src/app/[locale]/blog/categorie/[slug]/page.tsx",
    ]) {
      expect(lire(file)).toContain("rssFeed:");
    }
  });
});
