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
