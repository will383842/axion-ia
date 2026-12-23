/**
 * Fil d'Ariane de l'aperçu de gabarit : « Accueil » une seule fois (ajouté par
 * `<Breadcrumbs>`), puis le même ordre qu'un vrai article — Blog, titre.
 */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { GABARITS_ARTICLE } from "@/server/content-gen/blog/gabarits";
import { propsExempleArticle } from "../apercu-gabarit/[gabarit]/exemple-article";

vi.mock("next-intl/server", () => ({
  getLocale: async () => "fr",
  getTranslations: async () => (cle: string) => (cle === "home" ? "Accueil" : "Fil d'Ariane"),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children?: unknown }) => (
    <a href={href}>{children as never}</a>
  ),
}));

describe("aperçu de gabarit : fil d'Ariane", () => {
  it.each(GABARITS_ARTICLE)("%s : Accueil une seule fois, puis Blog et le titre", async (g) => {
    const { filAriane, view } = propsExempleArticle(g, "fr");
    const racine = document.createElement("div");
    racine.innerHTML = renderToStaticMarkup(
      await Breadcrumbs({ items: filAriane, variante: "v2", emitJsonLd: false }),
    );
    const libelles = [...racine.querySelectorAll("li")].map((li) => li.textContent);

    expect(libelles).toEqual(["Accueil", "Blog", view.title]);
  });
});
