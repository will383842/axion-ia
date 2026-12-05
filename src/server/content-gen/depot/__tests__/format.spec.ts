import { describe, expect, it } from "vitest";
import {
  assainirEnGardantApports,
  inlineVersHtml,
  lireDepotMarkdown,
  markdownVersHtml,
} from "../format";
import { markdownValide } from "./outils";

describe("lireDepotMarkdown", () => {
  it("lit en-tête, réponse directe, corps, FAQ et sources", () => {
    const r = lireDepotMarkdown(markdownValide());
    if (!r.ok) throw new Error(r.erreurs.join(";"));
    expect(r.article.slug).toBe("former-equipe-ia");
    expect(r.article.motCle).toBe("former équipe ia");
    expect(r.article.reponseDirecte).toMatch(/^Former une équipe/);
    expect(r.article.corpsHtml).toContain("<h2>Les bases</h2>");
    expect(r.article.corpsHtml).not.toContain("FAQ");
    expect(r.article.faq).toHaveLength(4);
    expect(r.article.faq[0]).toEqual({
      question: "Par où commencer ?",
      answer: "Par un cas concret de l'équipe.",
    });
    expect(r.article.sources.map((s) => s.url)).toEqual([
      "https://www.insee.fr/fr/accueil",
      "https://dares.travail-emploi.gouv.fr/",
    ]);
  });

  it("accepte « mot-clé » avec accent et préfère l'en-tête reponse_directe", () => {
    const md = markdownValide({ entete: "reponse_directe: Réponse imposée.\n" }).replace(
      "mot_cle:",
      "Mot-clé:",
    );
    const r = lireDepotMarkdown(md);
    if (!r.ok) throw new Error(r.erreurs.join(";"));
    expect(r.article.reponseDirecte).toBe("Réponse imposée.");
    expect(r.article.motCle).toBe("former équipe ia");
  });

  it("refuse en-tête absent, clé inconnue et champs obligatoires manquants", () => {
    expect(lireDepotMarkdown("## Titre\n\ntexte")).toMatchObject({ ok: false });
    const inconnue = lireDepotMarkdown(markdownValide({ entete: "auteur: moi\n" }));
    expect(inconnue.ok).toBe(false);
    const sansSlug = lireDepotMarkdown(markdownValide().replace("slug: former-equipe-ia\n", ""));
    expect(sansSlug).toMatchObject({ ok: false });
    if (!sansSlug.ok) expect(sansSlug.erreurs.join()).toContain("slug");
  });

  it("refuse un slug invalide", () => {
    const r = lireDepotMarkdown(markdownValide().replace("former-equipe-ia", "Former Équipe"));
    expect(r.ok).toBe(false);
  });

  it("signale sans refuser une méta courte, une FAQ courte et l'absence de sources", () => {
    const md = markdownValide()
      .replace(/meta_description: .*/, "meta_description: Trop courte.")
      .replace(/## Sources[\s\S]*$/, "");
    const r = lireDepotMarkdown(md);
    if (!r.ok) throw new Error(r.erreurs.join(";"));
    expect(r.avertissements.join(" ")).toMatch(/méta description/);
    expect(r.avertissements.join(" ")).toMatch(/aucune source/);
  });

  it("refuse un fichier trop long", () => {
    expect(lireDepotMarkdown("x".repeat(400_001))).toMatchObject({ ok: false });
  });
});

describe("sources", () => {
  it("écarte une URL qui sort de l'attribut href et échappe le titre", () => {
    const md = markdownValide().replace(
      /## Sources[\s\S]*$/,
      '## Sources\n\n- [<img src=x onerror=alert(1)>](https://a.com/"onmouseover="alert(2)\n- [<b>ok</b> & co](https://b.fr/?a=1&b=2)\n',
    );
    const r = lireDepotMarkdown(md);
    if (!r.ok) throw new Error(r.erreurs.join(";"));
    expect(r.article.sources).toEqual([{ title: "ok &amp; co", url: "https://b.fr/?a=1&amp;b=2" }]);
  });
});

describe("markdownVersHtml", () => {
  it("échappe le HTML brut et retire les liens non http(s)", () => {
    const h = markdownVersHtml("<script>alert(1)</script> [x](javascript:alert(1))");
    expect(h).not.toContain("<script>");
    expect(h).toContain("&lt;script&gt;");
    expect(h).not.toContain("javascript:");
  });

  it("rend listes, citations, gras et liens", () => {
    expect(markdownVersHtml("- a\n- b")).toBe("<ul><li>a</li><li>b</li></ul>");
    expect(markdownVersHtml("1. a\n2. b")).toBe("<ol><li>a</li><li>b</li></ol>");
    expect(markdownVersHtml("> cité")).toBe("<blockquote><p>cité</p></blockquote>");
    expect(inlineVersHtml("**gras** et [lien](https://a.fr)")).toBe(
      '<strong>gras</strong> et <a href="https://a.fr" rel="noopener noreferrer">lien</a>',
    );
  });
});

describe("tableaux markdown", () => {
  const TAB = "| Outil | Prix |\n| --- | :-: |\n| A | 10 € |\n| B | **20 €** |";

  it("rend un vrai tableau (thead, tbody, th, td), cellules inline comprises", () => {
    expect(markdownVersHtml(TAB)).toBe(
      "<table><thead><tr><th>Outil</th><th>Prix</th></tr></thead>" +
        "<tbody><tr><td>A</td><td>10 €</td></tr><tr><td>B</td><td><strong>20 €</strong></td></tr></tbody></table>",
    );
  });

  it("complète ou tronque les lignes courtes ou longues, échappe le HTML des cellules", () => {
    const h = markdownVersHtml("a | b\n--|--\nx |\n1 | 2 | 3\n<i>|y");
    expect(h).toContain("<tr><td>x</td><td></td></tr>");
    expect(h).toContain("<tr><td>1</td><td>2</td></tr>");
    expect(h).toContain("&lt;i&gt;");
  });

  it("garde le texte qui précède ou suit le tableau dans le même bloc", () => {
    const h = markdownVersHtml(`Avant\n${TAB}\nAprès ?`.replace("Après ?", ""));
    expect(h.startsWith("<p>Avant</p>\n<table>")).toBe(true);
  });

  it("ne prend pas pour un tableau une ligne à barre sans séparateur", () => {
    expect(markdownVersHtml("a | b\nc | d")).toBe("<p>a | b c | d</p>");
  });

  it("le tableau survit à lireDepotMarkdown et à l'assainissement du générateur", () => {
    const r = lireDepotMarkdown(markdownValide({ corps: `\n## Comparatif\n\n${TAB}\n` }));
    if (!r.ok) throw new Error(r.erreurs.join(";"));
    expect(r.article.corpsHtml).toContain("<table>");
    expect(assainirEnGardantApports(r.article.corpsHtml)).toContain("<td>10 €</td>");
  });
});

describe("marqueurs d'apport", () => {
  it("traversent l'échappement dans un paragraphe, sans afficher de texte", () => {
    const h = markdownVersHtml(
      "Texte <!--apport:B-->37 % [INSEE](https://www.insee.fr/x) 2024<!--/apport--> fin.",
    );
    expect(h).toContain("<!--apport:B-->");
    expect(h).toContain("<!--/apport-->");
    expect(h).not.toContain("&lt;!--");
  });

  it("un bloc de marqueurs seuls ne laisse pas de paragraphe vide", () => {
    const h = markdownVersHtml("<!--apport:A-->\n\nUn exemple.\n\n<!--/apport-->");
    expect(h).toBe("<!--apport:A-->\n<p>Un exemple.</p>\n<!--/apport-->");
  });

  it("tout autre HTML brut reste échappé", () => {
    expect(markdownVersHtml("<!-- note --> <b>x</b>")).toBe(
      "<p>&lt;!-- note --&gt; &lt;b&gt;x&lt;/b&gt;</p>",
    );
  });

  it("l'assainissement les garde (DOMPurify retire les commentaires sinon)", () => {
    const h = assainirEnGardantApports("<p><!--apport:C-->Angle PME<!--/apport--></p>");
    expect(h).toBe("<p><!--apport:C-->Angle PME<!--/apport--></p>");
  });

  it("ne passent ni dans la réponse directe ni dans la FAQ", () => {
    const md = markdownValide({
      entete: "reponse_directe: Réponse <!--apport:A-->directe<!--/apport-->.\n",
    });
    const r = lireDepotMarkdown(
      md.replace("Non, un outil simple suffit.", "Non <!--apport:A-->simple<!--/apport-->."),
    );
    if (!r.ok) throw new Error(r.erreurs.join(";"));
    expect(r.article.reponseDirecte).not.toContain("<!--");
    expect(JSON.stringify(r.article.faq)).not.toContain("apport");
  });
});

describe("tableaux : lignes pathologiques", () => {
  it("une ligne de séparation géante ne bloque pas la lecture", () => {
    const t0 = Date.now();
    const h = markdownVersHtml(`a|b\n|-${" ".repeat(300_000)}x`);
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(h).not.toContain("<table>");
  });

  it("accepte les séparateurs alignés et refuse un séparateur sans tiret", () => {
    expect(markdownVersHtml("a | b\n:-- | --:\n1 | 2")).toContain("<table>");
    expect(markdownVersHtml("a | b\n: | :\n1 | 2")).not.toContain("<table>");
  });
});
