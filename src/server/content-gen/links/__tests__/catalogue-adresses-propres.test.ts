import { describe, expect, it } from "vitest";
import { appendSourcesSection } from "@/server/content-gen/quality/article-quality";
import { controlerFaitsAvantPublication } from "@/server/content-gen/quality/faits-avant-publication";
import { detecterInterdits } from "@/lib/contenu/interdits-publication";
import { estLienFinancementFormation } from "@/data/external-links/hors-sujet-formation";
import { ALL_EXTERNAL_LINKS } from "@/data/external-links/master";

describe("catalogue des sources : adresses utilisables telles quelles", () => {
  it("aucune adresse ni aucun titre ne finit par un reste de Markdown", () => {
    const abimees = ALL_EXTERNAL_LINKS.filter((l) => /[`*]$/.test(l.url) || /[`*]$/.test(l.title));
    expect(abimees.map((l) => l.id)).toEqual([]);
  });

  it("une source proposée au rédacteur, recopiée proprement, ne retient pas l'article", () => {
    const d = controlerFaitsAvantPublication({
      contentType: "blog_from_title",
      inputPayload: {},
      output: {
        title: "Bien choisir une première tâche",
        bodyHtml:
          '<h2>Où lire la suite ?</h2><p>Le détail se lit sur <a href="https://presse.bpifrance.fr/?p=238142">la page de Bpifrance</a>.</p>',
      },
    });
    expect(d.action).toBe("publier");
  });

  // La plateforme ajoute elle-même le nom de la source en bas de page : si ce nom porte un mot
  // refusé, un article sain reste en brouillon sans que le rédacteur y soit pour rien.
  it("aucune source proposée hors sujet formation ne fait refuser l'article par son seul nom", () => {
    const proposees = ALL_EXTERNAL_LINKS.filter(
      (l) =>
        (l.status === "active" || l.status === "redirect_acceptable") &&
        !estLienFinancementFormation(l),
    );
    expect(proposees.length).toBeGreaterThan(200);
    const refusees = proposees.filter((l) => {
      const html = appendSourcesSection(`<p>Lire <a href="${l.url}">cette page</a>.</p>`, [l]);
      return (
        detecterInterdits(html, { actualite: false, financementPublicAutorise: false }).length > 0
      );
    });
    expect(refusees.map((l) => l.id)).toEqual([]);
  });
});
