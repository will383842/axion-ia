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

  it("retire la phrase qui parle au lecteur du dossier, et elle seule", () => {
    const fuite =
      "Notre dossier n'en cite ni le contenu ni les seuils, donc nous n'en tirons aucune conséquence.";
    const r = reparerMecaniquement({
      article: article(`<p>Vérifiez le texte officiel. ${fuite}</p>`) as never,
      metaDescription: "Courte.",
    });
    expect(r.article.bodyHtml).toBe("<p>Vérifiez le texte officiel.</p>");
    expect(r.reparations).toEqual(["phrase_interne_retiree"]);
  });

  it.each([
    "<p>Gardez votre dossier de transport.</p>",
    "<p>Notre dossier type vous aide.</p>",
    "<p>Le dossier ne dit pas tout.</p>",
    "<p>Notre dossier ne cite pas les 3 seuils, nous le disons.</p>",
    "<p>Notre dossier n'en cite pas le contenu, donc nous n'en tirons rien.</p>",
  ])("garde %s", (html) => {
    const r = reparerMecaniquement({ article: article(html) as never, metaDescription: "Courte." });
    expect(r.article.bodyHtml).toBe(html);
    expect(r.reparations).toEqual([]);
  });

  it.each([
    "Quand le dossier du client ne donne pas le délai, nous vous aidons à le demander.",
    "Si le dossier ne dit rien du prix, appelez-nous.",
    "Le dossier de consultation ne cite pas toujours les pénalités : nous les cherchons avec vous.",
    "Notre dossier de candidature ne dit pas tout, nous le complétons avec vous.",
  ])("relecture 5 : une phrase légitime reste : %s", (phrase) => {
    const html = `<p>Relisez le texte. ${phrase}</p>`;
    const r = reparerMecaniquement({ article: article(html) as never, metaDescription: "Courte." });
    expect(r.article.bodyHtml).toBe(html);
  });

  it("relecture 5 : « notre dossier de preuves » reste retiré", () => {
    const r = reparerMecaniquement({
      article: article(
        "<p>Relisez le texte. Notre dossier de preuves ne donne pas ce seuil, nous le disons.</p>",
      ) as never,
      metaDescription: "Courte.",
    });
    expect(r.article.bodyHtml).toBe("<p>Relisez le texte.</p>");
  });
});
