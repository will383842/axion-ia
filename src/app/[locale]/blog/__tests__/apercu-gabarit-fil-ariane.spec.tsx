/**
 * Fil d'Ariane de l'aperçu de gabarit : « Accueil » une seule fois, puis le même ordre qu'un vrai
 * article (Blog, titre). Rendu par `CorpsArticle2027`, comme la page publique.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { GABARITS_ARTICLE } from "@/server/content-gen/blog/gabarits";
import { CorpsArticle2027 } from "../_v2027/CorpsArticle";
import { propsExempleArticle } from "../apercu-gabarit/[gabarit]/exemple-article";

describe("aperçu de gabarit : fil d'Ariane", () => {
  it.each(GABARITS_ARTICLE)("%s : Accueil une seule fois, puis Blog et le titre", (g) => {
    const props = propsExempleArticle(g);
    const racine = document.createElement("div");
    racine.innerHTML = renderToStaticMarkup(<CorpsArticle2027 {...props} />);
    const libelles = [...racine.querySelectorAll(".b-fil li")].map((li) => li.textContent?.trim());

    expect(libelles).toEqual(["Accueil", "Blog", props.titre]);
  });
});
