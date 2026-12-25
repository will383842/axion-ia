/**
 * Hub /avis sans aucun avis publié : la page répond 200 (jamais notFound), état vide soigné,
 * aucun avis ni note inventés, aucun délai chiffré.
 */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const notFound = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  }),
);
vi.mock("next/navigation", () => ({ notFound }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children?: unknown }) => (
    <a href={String(href)}>{children as never}</a>
  ),
  redirect: () => {
    throw new Error("NEXT_REDIRECT");
  },
  usePathname: () => "/",
  useRouter: () => ({ push: () => undefined }),
  getPathname: () => "/",
}));
vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => {} }));
vi.mock("@/server/reviews/presence", () => ({ avisPublies: async () => false }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
const requete = vi.hoisted(() =>
  vi.fn(async () => {
    throw new Error("aucune requête d'avis attendue sans avis publié");
  }),
);
vi.mock("@/server/reviews/queries", () => ({
  getPublishedReviews: requete,
  getAggregateRating: requete,
  getOffreFacets: requete,
  getSectorFacets: requete,
  getCityFacets: requete,
  getDepartmentFacets: requete,
}));

import AvisHubPage from "../../page";

describe("hub /avis sans donnée", () => {
  it("ne lève pas notFound et rend un état vide sans faux avis", async () => {
    const page = await AvisHubPage({
      params: Promise.resolve({ locale: "fr" }),
      searchParams: Promise.resolve({}),
    });
    expect(notFound).not.toHaveBeenCalled();
    expect(requete).not.toHaveBeenCalled();
    const html = renderToStaticMarkup(page);
    expect(html).toContain("<h1");
    expect(html).toContain("Axion-IA.com");
    expect(html).toContain("/fr/avis/deposer");
    expect(html).not.toMatch(/AggregateRating|"Review"|ratingValue/);
    expect(html).not.toMatch(/\d+ avis publi|jours ouvrés|★/);
  });
});
