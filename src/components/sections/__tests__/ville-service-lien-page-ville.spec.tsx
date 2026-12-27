/** Lien retour des pages service × ville vers la page ville de référence, dans tous les rendus. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const apercu = vi.hoisted(() => ({ nouvelle: false }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => apercu.nouvelle,
  avecApercu: (_id: string, m: object) => m,
}));
vi.mock("next-intl/server", async (original) => ({
  ...(await original<object>()),
  setRequestLocale: () => undefined,
}));
vi.mock("@/server/content-gen/blog/get-articles-by-ville", () => ({
  getBlogArticlesByVille: async () => [],
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children?: React.ReactNode }) => (
    <a href={`/fr${String(href)}`}>{children}</a>
  ),
}));

import { renderVilleServicePage } from "@/components/sections/VilleServicePageTemplate";
import { lienPageVille } from "@/components/sections/lien-page-ville";
import { getVille, isVilleIndexable } from "@/content/villes";

const SERVICES = [
  ["audit", "audit"],
  ["interventions", "interventions"],
  ["implementation", "implementation"],
  ["un-a-un", "unAUn"],
  ["sites-web-augmentes", "sitesWeb"],
] as const;
const LIEN =
  /<a [^>]*href="\/fr\/implantations\/auvergne-rhone-alpes\/lyon"[^>]*>Tout ce que nous faisons à Lyon<\/a>/g;

const rendre = async (service: (typeof SERVICES)[number][0], villeSlug: string) =>
  renderToStaticMarkup(await renderVilleServicePage({ service, locale: "fr", villeSlug }));

describe("pages service × ville : lien vers la page ville", () => {
  it.each(SERVICES)("%s à Lyon, avec texte rédigé (en ligne et 2027)", async (service, cle) => {
    expect(getVille("lyon")!.copy?.services?.[cle]).toBeDefined();
    for (const nouvelle of [false, true]) {
      apercu.nouvelle = nouvelle;
      expect((await rendre(service, "lyon")).match(LIEN)).toHaveLength(1);
    }
    apercu.nouvelle = false;
  });

  // Aucune ville indexable n'a forcément de service sans texte : on retire le texte de Lyon.
  it.each(SERVICES)("%s à Lyon, sans texte rédigé pour ce service", async (service, cle) => {
    const services = getVille("lyon")!.copy!.services as Record<string, unknown>;
    const garde = services[cle];
    delete services[cle];
    try {
      // Une commune sans texte en sites web est redirigée vers une ville-hub : pas de rendu.
      for (const nouvelle of [false, true]) {
        apercu.nouvelle = nouvelle;
        const rendu = rendre(service, "lyon");
        if (service === "sites-web-augmentes") await expect(rendu).rejects.toThrow();
        else expect((await rendu).match(LIEN)).toHaveLength(1);
      }
    } finally {
      services[cle] = garde;
      apercu.nouvelle = false;
    }
  });

  it("aucun lien quand la page ville n'est pas indexable ou n'a pas de texte", () => {
    const lyon = getVille("lyon")!;
    expect(lienPageVille(lyon)).not.toBeNull();
    const inconnue = { ...lyon, slug: "ville-hors-liste" };
    expect(isVilleIndexable(inconnue.slug)).toBe(false);
    expect(lienPageVille(inconnue)).toBeNull();
    const sansTexte = { ...lyon };
    delete sansTexte.copy;
    expect(lienPageVille(sansTexte)).toBeNull();
  });

  it("villes retirées : plus de page, donc plus de lien possible", () => {
    expect(getVille("roanne")).toBeUndefined();
    expect(getVille("montrouge")).toBeUndefined();
  });
});
