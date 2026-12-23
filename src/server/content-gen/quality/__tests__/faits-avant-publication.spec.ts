import { describe, expect, it } from "vitest";
import { ALL_EXTERNAL_LINKS } from "@/data/external-links/master";
import {
  controlerFaitsAvantPublication,
  retirerPhrasesChiffreesSansSource,
} from "../faits-avant-publication";

const URL_OK = ALL_EXTERNAL_LINKS[0]!.url;
const lien = `<a href="${URL_OK}">source</a>`;
const mots = (n: number): string =>
  Array.from({ length: n }, (_, i) => `Mot${i % 40}x${(i * 7) % 13}`).join(" ");

function article(corps: string, extra: Record<string, unknown> = {}) {
  return { bodyHtml: corps, directAnswer: "Une réponse sans chiffre.", faq: [], ...extra };
}
const decider = (
  corps: string,
  opts: { type?: string; payload?: unknown; extra?: Record<string, unknown> } = {},
) =>
  controlerFaitsAvantPublication({
    contentType: opts.type ?? "blog_article",
    output: article(corps, opts.extra),
    inputPayload: opts.payload ?? {},
  });

describe("faits avant publication", () => {
  it("laisse passer un article sans chiffre ni lien, intact", () => {
    const corps = `<p>${mots(300)}.</p><h2>Titre</h2><p>${mots(300)}.</p>`;
    const d = decider(corps);
    expect(d).toEqual({ action: "publier", bodyHtml: corps, phrasesRetirees: [] });
  });

  it("garde une phrase chiffrée dans un paragraphe qui cite une source du catalogue", () => {
    const corps = `<p>Le marché a crû de 42 % en 2024. ${lien} ${mots(200)}.</p>`;
    const d = decider(corps);
    expect(d.action).toBe("publier");
    if (d.action === "publier") expect(d.bodyHtml).toBe(corps);
  });

  it("supprime la phrase chiffrée sans source, sans écrire de chiffre neuf", () => {
    const corps = `<p>${mots(400)}. Le marché a crû de 42 % en 2024. ${mots(100)}.</p>`;
    const d = decider(corps);
    expect(d.action).toBe("publier");
    if (d.action === "publier") {
      expect(d.bodyHtml).not.toContain("42");
      expect(d.phrasesRetirees).toHaveLength(1);
      expect(d.bodyHtml.match(/\d+\s*%/g)).toBeNull();
    }
  });

  it("retire le paragraphe entier s'il ne reste rien", () => {
    const r = retirerPhrasesChiffreesSansSource("<p>Cela coûte 300 €.</p><p>Autre texte.</p>");
    expect(r.bodyHtml).toBe("<p>Autre texte.</p>");
    expect(r.retirees).toHaveLength(1);
  });

  it("retient un lien hors catalogue", () => {
    const d = decider(`<p>${mots(100)} <a href="https://inventé.example/page">x</a>.</p>`);
    expect(d).toMatchObject({ action: "retenir", code: "lien-hors-catalogue" });
  });

  it("retient une actualité qui reprend le résumé RSS", () => {
    const resume = Array.from({ length: 60 }, (_, i) => `terme${i}`).join(" ");
    const d = decider(`<p>${resume}.</p><p>${mots(60)}.</p>`, {
      type: "blog_from_rss",
      payload: { rssContent: resume },
    });
    expect(d).toMatchObject({ action: "retenir", code: "reprise-source-rss" });
  });

  it("laisse passer une actualité réécrite", () => {
    const resume = Array.from({ length: 60 }, (_, i) => `terme${i}`).join(" ");
    const d = decider(`<p>${mots(300)}.</p>`, {
      type: "blog_from_rss",
      payload: { rssContent: resume },
    });
    expect(d.action).toBe("publier");
  });

  it("ne contrôle pas la reprise RSS hors actualités", () => {
    const resume = Array.from({ length: 60 }, (_, i) => `terme${i}`).join(" ");
    const d = decider(`<p>${resume}.</p>`, { payload: { rssContent: resume } });
    expect(d.action).toBe("publier");
  });

  it("retient un chiffre irréparable dans un titre", () => {
    const d = decider(`<h2>+80 % de gain</h2><p>${mots(300)}.</p>`);
    expect(d).toMatchObject({ action: "retenir", code: "chiffre-sans-source-irreparable" });
  });

  it("retient un chiffre de la réponse directe absent d'un bloc sourcé", () => {
    const d = decider(`<p>${mots(300)}.</p>`, { extra: { directAnswer: "Gain de 35 % garanti." } });
    expect(d).toMatchObject({ action: "retenir", code: "chiffre-sans-source-irreparable" });
  });

  it("tolère le chiffre de la réponse directe s'il figure dans un bloc sourcé", () => {
    const d = decider(`<p>Gain de 35 % mesuré. ${lien} ${mots(200)}.</p>`, {
      extra: { directAnswer: "Gain de 35 % mesuré." },
    });
    expect(d.action).toBe("publier");
  });

  it("retient si les suppressions amputent plus de 20 % du texte", () => {
    const d = decider(`<p>Hausse de 10 %. ${mots(5)}.</p>`);
    expect(d).toMatchObject({ action: "retenir", code: "trop-de-phrases-retirees" });
  });

  it("ne traite pas le bloc Sources de la plateforme comme une affirmation", () => {
    const corps = `<p>${mots(300)}.</p><section id="sources-axion"><h2>Sources</h2><ul><li><a href="${URL_OK}" target="_blank" rel="noopener noreferrer">Source officielle</a></li></ul></section>`;
    expect(decider(corps).action).toBe("publier");
  });

  it("taux retenu sur 8 exemples réalistes : au plus 3 retenus", () => {
    const exemples = [
      `<p>${mots(300)}.</p>`,
      `<p>${mots(300)}. L'adoption a atteint 61 % des PME. ${mots(50)}.</p>`,
      `<p>${mots(300)}. Gain de 12 % ${lien}.</p>`,
      `<p>${mots(250)}.</p><p>Une étude cite 3 entreprises sur 10. ${mots(80)}.</p>`,
      `<p>${mots(300)} <a href="https://faux.example/x">x</a>.</p>`,
      `<h2>Les 5 étapes</h2><p>${mots(300)}.</p>`,
      `<p>${mots(300)}. Coût moyen de 2 500 €. ${mots(40)}.</p>`,
      `<h2>Gagnez 40 % de temps</h2><p>${mots(300)}.</p>`,
    ];
    const retenus = exemples.filter((e) => decider(e).action === "retenir").length;
    expect(retenus).toBeLessThanOrEqual(3);
    expect(retenus).toBe(2);
  });
});

describe("faits avant publication : HTML jamais cassé, champs hors corps contrôlés", () => {
  const ouvertures = (h: string, b: string) => (h.match(new RegExp(`<${b}\\b`, "g")) ?? []).length;
  const fermetures = (h: string, b: string) => (h.match(new RegExp(`</${b}>`, "g")) ?? []).length;

  it("ne coupe pas une balise à cheval sur deux phrases : bloc intact, article retenu", () => {
    const html = `<p><strong>Le marché croît de 42 %. Il faut agir.</strong> Fin du texte.</p>`;
    expect(retirerPhrasesChiffreesSansSource(html)).toEqual({ bodyHtml: html, retirees: [] });
    const d = decider(`${html}<p>${mots(300)}.</p>`);
    expect(d).toMatchObject({ action: "retenir", code: "chiffre-sans-source-irreparable" });
  });

  it("ne vide pas une puce qui contient une sous-liste (balises orphelines)", () => {
    const html = `<ul><li>Point A<ul><li>Sous-point de 42 %.</li></ul></li><li>Point B.</li></ul>`;
    const r = retirerPhrasesChiffreesSansSource(html);
    expect(r.bodyHtml).toBe(html);
    for (const b of ["ul", "li"]) expect(ouvertures(r.bodyHtml, b)).toBe(fermetures(r.bodyHtml, b));
    expect(decider(`${html}<p>${mots(300)}.</p>`).action).toBe("retenir");
  });

  it("ne laisse pas un lien interne ouvert quand la phrase chiffrée est dans l'ancre", () => {
    const html = `<p>Voir <a href="/fr/appel">notre offre. Elle coûte 300 €</a> par mois. Autre.</p>`;
    expect(retirerPhrasesChiffreesSansSource(html).bodyHtml).toBe(html);
  });

  it("retire encore une phrase équilibrée portant du gras", () => {
    const r = retirerPhrasesChiffreesSansSource(
      "<p>Texte calme. <strong>Hausse de 42 %</strong> sur un an. Fin calme.</p>",
    );
    expect(r.bodyHtml).toBe("<p>Texte calme. Fin calme.</p>");
  });

  it.each([
    ["title", "Gagnez 40 % de temps avec l'IA"],
    ["metaDescription", "Les PME gagnent 3 000 € par an grâce à l'IA."],
    ["keyTakeaway", "80 % des PME adoptent l'IA."],
    ["excerpt", "Un gain de 25 % en un mois."],
  ])("retient un chiffre sans source dans le champ %s", (champ, valeur) => {
    const d = decider(`<p>${mots(300)}.</p>`, { extra: { [champ]: valeur } });
    expect(d).toMatchObject({ action: "retenir", code: "chiffre-sans-source-irreparable" });
  });

  it("retient un chiffre sans source dans l'avis d'expert", () => {
    const d = decider(`<p>${mots(300)}.</p>`, {
      extra: { expertQuote: { name: "X", text: "On gagne 30 % de temps." } },
    });
    expect(d).toMatchObject({ action: "retenir", code: "chiffre-sans-source-irreparable" });
  });

  it("compare l'actualité au texte nu d'un résumé RSS en HTML", () => {
    const termes = Array.from({ length: 60 }, (_, i) => `terme${i}`);
    const resumeHtml = termes.map((t) => `<span class="x">${t}</span>`).join(" ");
    const d = decider(`<p>${termes.join(" ")}.</p><p>${mots(150)}.</p>`, {
      type: "blog_from_rss",
      payload: { rssContent: resumeHtml },
    });
    expect(d).toMatchObject({ action: "retenir", code: "reprise-source-rss" });
  });
});

describe("faits avant publication : année sans chiffre quantifié", () => {
  const phraseAvec = (phrase: string) => `<p>${mots(300)}. ${phrase} ${mots(300)}.</p>`;

  it("conserve une phrase datée sans pourcentage, montant ni proportion", () => {
    const phrase = "En 2026, l'article 50 de l'AI Act impose une obligation de transparence.";
    // AUD-L3 : la référence à l'AI Act est couverte par une source de l'article.
    const d = decider(phraseAvec(phrase), {
      extra: { sourcesFactCheck: [{ url: "https://eur-lex.europa.eu/eli/reg/2024/1689/oj" }] },
    });
    expect(d.action).toBe("publier");
    if (d.action === "publier") {
      expect(d.bodyHtml).toContain("l'article 50 de l'AI Act");
      expect(d.phrasesRetirees).toHaveLength(0);
    }
  });

  it.each([
    ["pourcentage", "En 2026, 42 % des entreprises utilisent l'IA."],
    ["montant", "En 2026, le budget atteint 50 000 euros par équipe."],
    ["montant en M€", "En 2026, le marché pèse 12 M€ en France."],
    ["proportion", "En 2026, 1 sur 3 des dirigeants forme ses équipes."],
    ["multiplicateur", "En 2026, la productivité est multipliée par 3 fois."],
  ])("retire la phrase datée avec %s sans source", (_nom, phrase) => {
    const d = decider(phraseAvec(phrase));
    expect(d.action).toBe("publier");
    if (d.action === "publier") {
      expect(d.phrasesRetirees).toHaveLength(1);
      expect(d.bodyHtml).not.toContain("En 2026");
    }
  });
});
