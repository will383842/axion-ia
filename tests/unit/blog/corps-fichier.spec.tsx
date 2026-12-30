/** Un article de fichier (prose brute) rendu par `CorpsArticle2027` : texte intégral, dans l'ordre. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { CorpsArticle2027 } from "@/app/[locale]/blog/_v2027/CorpsArticle";
import { propsExempleArticle } from "@/app/[locale]/blog/apercu-gabarit/[gabarit]/exemple-article";
import { htmlDesBlocs, parseBody } from "@/app/[locale]/blog/corps-fichier";
import { BLOG_POSTS } from "@/content/blog";
import { texteLisible } from "@/lib/seo/gabarits-articles-jsonld";

const mots = (s: string) => s.match(/[\p{L}\d&<]+/gu) ?? [];

describe("corps d'un article de fichier", () => {
  const PROSE =
    "Première phrase, avec « R&D » et a < b. Deuxième phrase. Les étapes : 1) lister les tâches, 2) choisir, 3) mesurer. Et ensuite on recommence.";

  it("paragraphes et liste, texte échappé et complet", () => {
    const html = htmlDesBlocs(parseBody(PROSE));
    expect(html).toContain("<ol><li>lister les tâches</li>");
    expect(html).toContain("R&amp;D");
    expect(mots(texteLisible(html))).toEqual(mots(PROSE.replace(/\s\d\)/g, "")));
  });

  it("rendu 2027 : tout le texte est à l'écran", () => {
    const rendu = renderToStaticMarkup(
      <CorpsArticle2027
        {...propsExempleArticle("analyse")}
        html={htmlDesBlocs(parseBody(PROSE))}
        sommaire={[]}
      />,
    );
    for (const t of ["Première phrase", "Deuxième phrase.", "choisir", "Et ensuite on recommence."])
      expect(rendu).toContain(t);
  });

  it("aucun article de fichier aujourd'hui : si l'un revient, vérifier sa signature et sa mention IA", () => {
    expect(BLOG_POSTS).toHaveLength(0);
  });
});
