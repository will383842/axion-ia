import { describe, expect, it } from "vitest";
import { inlineVersHtml, lireDepotMarkdown, markdownVersHtml } from "../format";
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
