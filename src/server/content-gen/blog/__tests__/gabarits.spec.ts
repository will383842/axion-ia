import { describe, expect, it } from "vitest";
import { gabaritPourJob } from "../gabarits";

const job = (contentType: string, plan365?: Record<string, unknown>) =>
  ({ contentType, inputPayload: plan365 ? { plan365 } : {} }) as never;

describe("gabaritPourJob", () => {
  it("faq + repère → faq", () => {
    expect(gabaritPourJob(job("blog_from_title", { modele: "faq", typeDuTitre: 1 }), "")).toBe(
      "faq",
    );
  });
  it("actualité → analyse, guide-pilier → guide", () => {
    expect(
      gabaritPourJob(job("blog_from_title", { modele: "actualite", typeDuTitre: 1 }), ""),
    ).toBe("analyse");
    expect(
      gabaritPourJob(job("blog_from_title", { modele: "guide-pilier", typeDuTitre: 1 }), ""),
    ).toBe("guide");
  });
  it("sans repère → analyse (comme avant)", () => {
    expect(gabaritPourJob(job("blog_from_title", { modele: "faq" }), "")).toBe("analyse");
    expect(gabaritPourJob(job("blog_from_title"), "")).toBe("analyse");
  });
  it("autre contentType → inchangé", () => {
    expect(gabaritPourJob(job("comparison"), "")).toBe("comparatif");
    expect(gabaritPourJob(null, "")).toBe("analyse");
  });
});

describe("détection prudente des anciens articles (sans modèle)", () => {
  const ancien = (html: string, titre: string, type = "blog_from_title") =>
    gabaritPourJob(job(type), html, titre);
  const h2 = (...t: string[]) => t.map((x) => `<h2>${x}</h2><p>Texte.</p>`).join("");
  const table = (n: number) => `<table>${"<tr><td>a</td><td>b</td></tr>".repeat(n)}</table>`;

  it("grand tableau → comparatif ; petit tableau → analyse", () => {
    expect(ancien(table(5), "Outil A et outil B")).toBe("comparatif");
    expect(ancien(table(3), "Outil A et outil B")).toBe("analyse");
  });
  it("étapes H2 → guide ; liste ordonnée + titre de guide → guide ; liste seule → analyse", () => {
    expect(ancien(h2("Étape 1 : cadrer", "Étape 2 : tester"), "Automatiser")).toBe("guide");
    const ol = "<ol><li>a</li><li>b</li><li>c</li></ol>";
    expect(ancien(ol, "Comment mettre en place un chatbot")).toBe("guide");
    expect(ancien(ol, "Les risques de l'IA")).toBe("analyse");
  });
  it("définition, cas, sélection, faq : signal net dans le titre", () => {
    expect(ancien(h2("A", "B"), "Qu'est-ce que le RAG ?")).toBe("definition");
    expect(ancien(h2("A"), "Étude de cas : une PME lyonnaise")).toBe("cas");
    expect(ancien(h2("Zapier", "Make", "n8n"), "7 outils d'automatisation")).toBe("selection");
    expect(ancien(h2("Zapier"), "7 outils d'automatisation")).toBe("analyse");
    expect(
      ancien(h2("Comment choisir ?", "Quel prix ?", "Pourquoi former ?"), "Vos questions sur l'IA"),
    ).toBe("faq");
  });
  it("cas ambigus → analyse ; chiffres jamais détecté", () => {
    expect(ancien(h2("Comment choisir ?", "Quel prix ?", "Contexte"), "Notre analyse")).toBe(
      "analyse",
    );
    expect(ancien(h2("A", "B", "C"), "Les chiffres clés de l'IA en 2026")).toBe("analyse");
    expect(ancien("", "Qu'est-ce que le RAG ?")).toBe("analyse");
  });
  it("le titre se lit aussi dans le H1 du corps", () => {
    expect(gabaritPourJob(job("blog_article"), "<h1>Qu'est-ce que le RAG ?</h1><p>x</p>")).toBe(
      "definition",
    );
  });
  it("job avec modèle, actualité et autres types → inchangés", () => {
    expect(
      gabaritPourJob(job("blog_from_title", { modele: "analyse", typeDuTitre: 1 }), table(5), "x"),
    ).toBe("analyse");
    expect(ancien(table(5), "x", "blog_from_rss")).toBe("analyse");
    expect(ancien(table(5), "x", "landing_ville")).toBe("analyse");
    expect(ancien("", "x", "what_is_x")).toBe("definition");
  });
});
