import { describe, expect, it } from "vitest";
import {
  couperMetaDescription,
  META_DESCRIPTION_MAX,
  reparerMecaniquement,
} from "./reparation-mecanique";

const article = (bodyHtml: string) => ({ directAnswer: "Réponse.", bodyHtml, faq: [] });

describe("réparation mécanique (C44)", () => {
  it("coupe la méta à 160 sur une fin de phrase ou de mot, sans rien ajouter", () => {
    const longue = `${"Une phrase de dix mots environ pour remplir la place. ".repeat(5)}Fin.`;
    const c = couperMetaDescription(longue);
    expect(c.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
    expect(longue.startsWith(c.replace(/…$/, ""))).toBe(true);
    expect(couperMetaDescription("Courte.")).toBe("Courte.");
  });
  it("retire un H1 et les résidus markdown, rétrograde les H2 au-delà de 8", () => {
    const h2 = Array.from({ length: 10 }, (_, i) => `<h2>Titre ${i}</h2><p>**gras** ${i}</p>`).join(
      "",
    );
    const r = reparerMecaniquement({
      article: article(`<h1>Doublon</h1>${h2}`) as never,
      metaDescription: "x".repeat(200),
    });
    expect(r.article.bodyHtml).not.toMatch(/<h1/i);
    expect(r.article.bodyHtml).not.toContain("**");
    expect((r.article.bodyHtml.match(/<h2/g) ?? []).length).toBe(8);
    expect((r.article.bodyHtml.match(/<h3/g) ?? []).length).toBe(2);
    expect((r.article.bodyHtml.match(/<\/h3>/g) ?? []).length).toBe(2);
    expect(r.metaDescription.length).toBeLessThanOrEqual(160);
    expect(r.reparations).toEqual(
      expect.arrayContaining([
        "meta_description_coupee",
        "h1_dans_le_corps_retire",
        "residus_markdown_retires",
        "h2_en_trop_passes_en_h3",
      ]),
    );
  });
  it("texte conforme : aucune réparation", () => {
    const r = reparerMecaniquement({
      article: article("<h2>A</h2><p>b</p>") as never,
      metaDescription: "ok",
    });
    expect(r.reparations).toEqual([]);
  });
});
