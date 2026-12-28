/** Page ville, ancien rendu : les liens vers les pages service × ville (villes publiables seulement). */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={`/fr${href}`}>{children}</a>
  ),
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => {} }));
vi.mock("next/navigation", () => ({ notFound: () => {}, permanentRedirect: () => {} }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_c: string, m: unknown) => m,
}));
vi.mock("@/server/content-gen/blog/get-articles-by-ville", () => ({
  getBlogArticlesByVille: async () => [],
}));
// Blocs sans rapport avec ces liens (dont des composants serveur asynchrones).
vi.mock("@/components/layout/Container", () => ({
  Container: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/layout/Section", () => ({
  Section: ({ children }: { children: React.ReactNode }) => <section>{children}</section>,
}));
vi.mock("@/components/marketing/Cta", () => ({ Cta: () => null }));
vi.mock("@/components/marketing/HeroBadge", () => ({ HeroBadge: () => null }));
vi.mock("@/components/marketing/ArticleCard", () => ({ ArticleCard: () => null }));
vi.mock("@/components/marketing/JsonLdGraph", () => ({ JsonLdGraph: () => null }));
vi.mock("@/components/visual/Illustration", () => ({ Illustration: () => null }));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/videos/EncartEnVideo", () => ({ EncartEnVideo: () => null }));
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({
  InfographiesDeLaPage: () => null,
}));
vi.mock("@/components/equipe/CollaborateursProches", () => ({
  CollaborateursProches: () => null,
}));
vi.mock("@/components/galerie/LienImageVille", () => ({ LienImageVille: () => null }));
vi.mock("@/components/reviews/BlocAvis", () => ({ BlocAvis: () => null }));
vi.mock("@/components/ville/VilleCommunesProches", () => ({ VilleCommunesProches: () => null }));
vi.mock("@/components/ville/VilleFaqGeolocalisee", () => ({ VilleFaqGeolocalisee: () => null }));
vi.mock("@/components/ville/VilleFicheLocale", () => ({ VilleFicheLocale: () => null }));
vi.mock("@/components/local/SignaturePageLocale", () => ({ SignaturePageLocale: () => null }));
vi.mock("@/components/local/SourceChiffre", () => ({ SourceChiffre: () => null }));

import VillePage from "@/app/[locale]/implantations/[region]/[ville]/page";

const rendre = async (ville: string) =>
  renderToStaticMarkup(
    await VillePage({
      params: Promise.resolve({ locale: "fr", region: "auvergne-rhone-alpes", ville }),
    }),
  );

describe("page ville, ancien rendu : liens vers les pages de la ville", () => {
  it("Lyon : un lien vers la page formation, avant les autres services", async () => {
    const html = await rendre("lyon");
    expect(html.split('href="/fr/formations/par-ville/lyon"')).toHaveLength(2);
    expect(html).toContain(">Formation IA en entreprise à Lyon</a>");
    expect(html.indexOf("/fr/formations/par-ville/lyon")).toBeLessThan(
      html.indexOf("/fr/audit/par-ville/lyon"),
    );
  });

  it("ville sans page de référence (Romans-sur-Isère) : aucun lien service × ville", async () => {
    const html = await rendre("romans-sur-isere");
    expect(html).toContain("Romans-sur-Isère");
    expect(html).not.toContain("/par-ville/");
  });
});
