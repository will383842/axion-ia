/**
 * Cartes du blog : une carte sans photo à la une montre l'image PROPRE de l'article (schéma local,
 * sinon photo créditée de son texte), jamais deux fois la même photo sur une page.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { corps, findMany } = vi.hoisted(() => {
  const corps = new Map<string, string>();
  const findMany = vi.fn(async ({ where }: { where: { slug: { in: string[] } } }) =>
    where.slug.in.flatMap((slug) => {
      const body = corps.get(slug);
      return body === undefined ? [] : [{ slug, body }];
    }),
  );
  return { corps, findMany };
});
vi.mock("@/lib/prisma", () => ({ prisma: { articleTranslation: { findMany } } }));
vi.mock("next/image", () => ({
  default: (p: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={String(p.src)} alt={String(p.alt)} style={p.style as never} />
  ),
}));
vi.mock("next/link", () => ({
  default: (p: { href: string; children?: unknown }) => <a href={p.href}>{p.children as never}</a>,
}));

import { carteDepuisVue } from "../../../src/app/[locale]/blog/_v2027/Corps";
import { CarteArticle } from "../../../src/app/[locale]/blog/_v2027/commun";
import { CarteB } from "../../../src/app/[locale]/blog/_v2027/nv";
import {
  illustrerCartes,
  MAX_PHOTOS_PAR_ARTICLE,
  photosDuTexte,
} from "../../../src/app/[locale]/blog/_v2027/images-des-cartes";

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
});

describe("image propre d'une carte", () => {
  it("schéma local de tête : montré entier, sans lire le texte", async () => {
    const [c] = await cartes(vue("a", "/images/articles/a.png"));
    expect(c!.photo).toMatchObject({ src: "/images/articles/a.png", credit: null, entiere: true });
    expect(findMany).not.toHaveBeenCalled();
    const html = renderToStaticMarkup(<CarteArticle a={c!} />);
    expect(html).toContain('src="/images/articles/a.png"');
    expect(html).toContain("object-fit:contain");
    // Le cadre 16/9 vient de la feuille (`.b-ph`, `.bl-ph`), jamais du style en ligne.
    expect(html).not.toContain("aspect-ratio");
  });

  it("photo créditée du texte", async () => {
    corps.set("a", `<p>Texte</p>${figure("un", "Jos&#233; &amp; Co")}`);
    const [c] = await cartes(vue("a"));
    expect(c!.photo).toEqual({
      src: "https://images.unsplash.com/photo-un?ixid=1&w=1600",
      alt: expect.any(String),
      credit: "José & Co",
    });
    for (const Carte of [CarteArticle, CarteB])
      expect(renderToStaticMarkup(<Carte a={c!} />)).toContain("José &amp; Co");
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
    for (const tete of [
      null,
      "//evil.test/a.png",
      "/api/og?x=1",
      "https://evil.test/a.png",
      "/images/hero.webp",
      "/images/articles/../a.png",
    ]) {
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
