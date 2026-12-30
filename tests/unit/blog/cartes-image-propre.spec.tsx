/**
 * Cartes du blog : une carte sans photo à la une montre l'image PROPRE de l'article (schéma local,
 * sinon photo créditée de son texte), jamais deux fois la même photo sur une page.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { corps, findMany, index, rubrique } = vi.hoisted(() => {
  const corps = new Map<string, string>();
  const findMany = vi.fn(async ({ where }: { where: { slug: { in: string[] } } }) =>
    where.slug.in.flatMap((slug) => {
      const body = corps.get(slug);
      return body === undefined ? [] : [{ slug, body }];
    }),
  );
  const index: Record<string, unknown>[] = [];
  const rubrique: Record<string, unknown>[] = [];
  return { corps, findMany, index, rubrique };
});
// Importé par l'ancienne vue de la page de rubrique ; next-intl ne se résout pas sous vitest.
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
vi.mock("@/server/content-gen/blog/loader", () => ({ loadBlogIndexForView: async () => index }));
vi.mock("@/server/content-gen/blog/category-loader", async (original) => ({
  ...(await original<typeof import("@/server/content-gen/blog/category-loader")>()),
  getDbArticlesByCategorySlug: async () => rubrique,
}));
vi.mock("@/lib/prisma", () => ({ prisma: { articleTranslation: { findMany } } }));
vi.mock("next/image", () => ({
  default: (p: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={String(p.src)}
      alt={String(p.alt)}
      width={p.width as number}
      height={p.height as number}
      style={p.style as never}
    />
  ),
}));
vi.mock("next/link", () => ({
  default: (p: { href: string; children?: unknown }) => <a href={p.href}>{p.children as never}</a>,
}));

import { CorpsBlog2027, carteDepuisVue } from "../../../src/app/[locale]/blog/_v2027/Corps";
import { CarteArticle } from "../../../src/app/[locale]/blog/_v2027/commun";
import {
  illustrerCartes,
  MAX_PHOTOS_PAR_ARTICLE,
  photosDuTexte,
} from "../../../src/app/[locale]/blog/_v2027/images-des-cartes";
import { CarteB } from "../../../src/app/[locale]/blog/_v2027/nv";
import { articlesDeRubrique } from "../../../src/app/[locale]/blog/_v2027/CorpsRubrique";
import { CorpsBlogPage2027 } from "../../../src/app/[locale]/blog/page/[num]/_v2027/Corps";
import { generateMetadata } from "../../../src/app/[locale]/blog/categorie/[slug]/page";

const photo = (id: string) => `https://images.unsplash.com/photo-${id}?ixid=1&amp;w=1600`;
/** La forme exacte écrite par `inject-body-images.ts`. */
const figure = (id: string, nom = "Jane Doe") =>
  `<figure><img src="${photo(id)}" alt="Bureau ${id}" loading="lazy" />` +
  `<figcaption>Photo : <a href="https://unsplash.com/@jane?utm_source=x&amp;utm_medium=referral">${nom}</a>` +
  ` sur <a href="https://unsplash.com/?utm_source=x">Unsplash</a></figcaption></figure>`;

const vue = (slug: string, featuredImage: string | null = null) => ({
  slug,
  title: `Titre ${slug}`,
  excerpt: "Chapo",
  publishedAt: "2026-12-01",
  updatedAt: null,
  readingTime: "5 min",
  categorySlug: "blog-formations-ia",
  featuredImage,
});
const cartes = (...v: ReturnType<typeof vue>[]) => illustrerCartes(v.map(carteDepuisVue));

beforeEach(() => {
  corps.clear();
  findMany.mockClear();
  index.length = 0;
  rubrique.length = 0;
});

describe("image propre d'une carte", () => {
  it("schéma local de tête : montré entier, sans lire le texte", async () => {
    const [c] = await cartes(vue("a", "/images/articles/a.png"));
    expect(c!.photo).toMatchObject({ src: "/images/articles/a.png", credit: null, entiere: true });
    expect(findMany).not.toHaveBeenCalled();
    const html = renderToStaticMarkup(<CarteArticle a={c!} />);
    expect(html).toContain('src="/images/articles/a.png"');
    expect(html).toContain("object-fit:contain");
    // Dimensions posées (rien ne bouge au chargement) ; le cadre reste aux feuilles de style.
    expect(html).toContain('width="1200" height="675"');
    expect(html).not.toContain("aspect-ratio");
  });

  it("seuls les fichiers sous /images/articles/ sont repris", async () => {
    for (const tete of [
      "/image-bank/x/y.png",
      "/images/a.png",
      "/images/articles/../../image-bank/x/y.png",
      "/images/articles/%2e%2e/a.png",
    ]) {
      const [c] = await cartes(vue("a", tete));
      expect(c!.photo, tete).toBeUndefined();
    }
  });

  it("photo créditée du texte", async () => {
    corps.set("a", `<p>Texte</p>${figure("un", "Jos&#233; &amp; Co")}`);
    const [c] = await cartes(vue("a"));
    expect(c!.photo).toEqual({
      src: "https://images.unsplash.com/photo-un?ixid=1&w=1600",
      alt: expect.any(String),
      credit: "José & Co",
    });
  });

  it("photo sans crédit complet refusée : dessin", async () => {
    corps.set(
      "a",
      `<figure><img src="${photo("sans")}" alt="x" /></figure>` +
        `<figure><img src="${photo("unsplash-seul")}" alt="x" /><figcaption>sur <a href="https://unsplash.com/?a=1">Unsplash</a></figcaption></figure>` +
        `<figure><img src="${photo("sans-lien")}" alt="x" /><figcaption>Photo : Jane Doe</figcaption></figure>` +
        `<figure><img src="https://evil.test/x.jpg" alt="x" /><figcaption><a href="https://unsplash.com/@j">J</a></figcaption></figure>`,
    );
    const [c] = await cartes(vue("a"));
    expect(c!.photo).toBeUndefined();
  });

  it("aucune image : dessin ; adresse de tête inutilisable : pas d'image", async () => {
    corps.set("a", "<p>Texte seul</p>");
    for (const tete of [null, "//evil.test/a.png", "/api/og?x=1", "https://evil.test/a.png"]) {
      const [c] = await cartes(vue("a", tete));
      expect(c!.photo).toBeUndefined();
    }
  });

  it("pas de doublon sur une page : la suivante de l'article, sinon le dessin", async () => {
    corps.set("a", figure("un"));
    corps.set("b", figure("un") + figure("deux"));
    corps.set("c", figure("un") + figure("deux"));
    const [a, b, c] = await cartes(vue("a"), vue("b"), vue("c"));
    expect(a!.photo!.src).toContain("photo-un");
    expect(b!.photo!.src).toContain("photo-deux");
    expect(c!.photo).toBeUndefined();
  });

  it("ce qui entre dans le cache reste petit (limite Next : 2 Mo)", () => {
    const html =
      "x".repeat(50_000) + Array.from({ length: 20 }, (_, i) => figure(`p${i}`)).join("");
    const extrait = photosDuTexte(html);
    expect(extrait).toHaveLength(MAX_PHOTOS_PAR_ARTICLE);
    expect(JSON.stringify(extrait).length * 100).toBeLessThan(500_000);
  });
});

/** Vue d'index avec une photo de tête Unsplash créditée. */
const vuePhoto = (i: number) => ({
  ...vue(`p${i}`, `https://images.unsplash.com/photo-t${i}`),
  photographerName: `Photographe ${i}`,
  photographerUrl: `https://unsplash.com/@p${i}`,
});
const credits = (html: string) =>
  [...html.matchAll(/<p class="bl-credit">[\s\S]*?<\/p>/g)].map((m) =>
    m[0].replace(/<[^>]+>|<!-- -->/g, ""),
  );

describe("crédit du photographe sur les cartes", () => {
  it("carte du hub et des articles liés (CarteB) : texte simple ; rien sans crédit", async () => {
    corps.set("a", figure("un"));
    const [a] = await cartes(vue("a"));
    const html = renderToStaticMarkup(<CarteB a={a!} />);
    expect(credits(html)).toEqual([expect.stringContaining("Jane Doe")]);
    expect(html.match(/<p class="bl-credit">[\s\S]*?<\/p>/)![0]).not.toContain("<a ");
    const [b] = await cartes(vue("b", "/images/articles/b.png"));
    expect(credits(renderToStaticMarkup(<CarteB a={b!} />))).toEqual([]);
  });

  it("hub : à la une et cartes suivantes", async () => {
    index.push(vuePhoto(1), vuePhoto(2));
    const html = renderToStaticMarkup(await CorpsBlog2027());
    const une = /<article class="b-une">[\s\S]*?<\/article>/.exec(html)![0];
    expect(credits(une)).toEqual([expect.stringContaining("Photographe 1")]);
    expect(credits(html)).toHaveLength(2);
  });

  it("page N : tête de page et cartes", async () => {
    index.push(...Array.from({ length: 22 }, (_, i) => vuePhoto(i)));
    const html = renderToStaticMarkup(await CorpsBlogPage2027({ page: 2 }));
    expect(credits(html)).toEqual([
      expect.stringContaining("Photographe 20"),
      expect.stringContaining("Photographe 21"),
    ]);
  });
});

describe("métadonnées d'une rubrique", () => {
  it("generateMetadata ne lit aucun texte d'article ; l'affichage, si", async () => {
    const slug = "blog-formations-ia";
    rubrique.push({ ...vue("a"), route: "blog", featuredImageAlt: null });
    const meta = await generateMetadata({ params: Promise.resolve({ locale: "fr", slug }) });
    expect(meta.title).toBeTruthy();
    expect(findMany).not.toHaveBeenCalled();
    await articlesDeRubrique(slug);
    expect(findMany).toHaveBeenCalled();
  });
});
