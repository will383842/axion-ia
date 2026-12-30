import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GABARITS_2027 } from "@/app/[locale]/blog/_v2027/gabarits";
import { preparerFaq2027 } from "@/app/[locale]/blog/_v2027/gabarits/faq";
import { faqPageUnique } from "@/components/content-gen/faq-page-unique";
import type { SortieGabarit2027 } from "@/app/[locale]/blog/_v2027/gabarits/types";

const entree = (html: string) => ({
  html,
  titre: "T",
  categorySlug: null,
  villeNom: null,
  pageUrl: "https://axion-ia.com/fr/blog/x",
});
const REP = "Réponse détaillée de la question numéro";
const faq = (n: number) =>
  "<h1>Titre du corps</h1><p>Introduction avant.</p><h2>Questions fréquentes</h2><p>Mot d’accueil.</p>" +
  Array.from(
    { length: n },
    (_, i) => `<h3>Question ${i + 1} ?</h3><p>${REP} ${i + 1}, assez longue.</p>`,
  ).join("") +
  "<h2>Pour aller plus loin</h2><p>Texte final.</p>";

const rendre = (s: SortieGabarit2027) =>
  s.blocs.map((b) => (b.type === "html" ? b.html : renderToStaticMarkup(<>{b.noeud}</>))).join("");
const mots = (h: string) =>
  h
    .replace(/<[^>]+>/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;

describe("gabarit v2027 FAQ", () => {
  it("est branché sur la clé faq", () => {
    expect(GABARITS_2027.faq).toBe(preparerFaq2027);
  });

  it("grille, détails natifs (1er ouvert), texte conservé, aucun H1", () => {
    const s = preparerFaq2027(entree(faq(6)));
    expect(s.feuille).toBe("blog-gabarit-faq");
    const h = rendre(s);
    expect(h).toContain("Les 6 questions");
    for (let i = 1; i <= 6; i++) {
      expect(h).toContain(`href="#q-${i}"`);
      expect(h).toContain(`id="q-${i}"`);
      expect(h).toContain(`${REP} ${i}, assez longue.`);
      expect(h).toContain(`Question ${i} ?`);
    }
    for (const t of [
      "Titre du corps",
      "Introduction avant.",
      "Questions fréquentes",
      "Mot d’accueil.",
      "Pour aller plus loin",
      "Texte final.",
    ])
      expect(h).toContain(t);
    expect(h.match(/<details/g)).toHaveLength(6);
    expect(h.match(/<details[^>]*\bopen/g)).toHaveLength(1);
    expect(h).toMatch(/<details id="q-1" open/);
    expect(h).not.toMatch(/<h1\b/i);
    expect(h).not.toContain("FAQPage");
    expect(s.jsonLdEnPlus).toEqual([]);
  });

  it("encart « Votre question n’est pas là ? » vers /fr/appel ; pointEncart après toutes les réponses", () => {
    const s = preparerFaq2027(entree(faq(6)));
    const h = rendre(s);
    expect(h).toContain("Votre question n’est pas là ?");
    expect(h).toContain('href="/fr/appel"');
    const i = s.pointEncart!;
    expect(i).toBeGreaterThan(0);
    const avant = rendre({ ...s, blocs: s.blocs.slice(0, i) });
    const apres = rendre({ ...s, blocs: s.blocs.slice(i) });
    expect(avant).toContain('id="q-6"');
    expect(avant.indexOf("Votre question")).toBeGreaterThan(avant.indexOf('id="q-6"'));
    expect(apres).not.toContain('id="q-');
    expect(apres).toContain("Texte final.");
  });

  it("peu de questions : l'encart vient après l'encadré, avec ou sans suite", () => {
    const s = preparerFaq2027(entree(faq(3)));
    expect(rendre(s).match(/<details/g)).toHaveLength(3);
    expect(s.blocs[s.pointEncart!]).toMatchObject({ type: "html" });
    const fin = preparerFaq2027(entree(faq(3).replace(/<h2>Pour aller plus loin[\s\S]*$/, "")));
    expect(fin.pointEncart).toBe(fin.blocs.length);
  });

  it("aucune FAQPage de plus : faqPageUnique reste seule", () => {
    const html = faq(5);
    expect(rendre(preparerFaq2027(entree(html)))).not.toContain("FAQPage");
    const { jsonLd } = faqPageUnique([], html);
    expect(jsonLd).not.toBeNull();
  });

  it("sans FAQ reconnue : repli Analyse, rien de perdu", () => {
    const s = preparerFaq2027(entree("<h2>Un titre</h2><p>Seul.</p>"));
    expect(s.feuille).toBe("blog-gabarit-analyse");
    expect(rendre(s)).toContain("Seul.");
  });

  it("pas de 'use client', [data-en-bref] éventuel de 40 à 60 mots", () => {
    const h = rendre(preparerFaq2027(entree(faq(5))));
    const bref = /<[^>]*data-en-bref[^>]*>([\s\S]*?)<\/p>/.exec(h);
    if (bref) {
      const n = mots(bref[1]!);
      expect(n).toBeGreaterThanOrEqual(40);
      expect(n).toBeLessThanOrEqual(60);
    }
    expect(h).not.toContain("use client");
  });

  it("les réponses gardent leurs liens et leurs listes", () => {
    const html =
      "<h2>Questions fréquentes</h2>" +
      '<h3>Combien de temps ?</h3><p>Voir la <a href="/fr/journee-ia">Journée IA</a>.</p><ul><li>Une puce</li></ul>' +
      '<h3>Et le coût ?</h3><p>Voir <a href="/fr/appel">l’appel</a>.</p>';
    const h = rendre(preparerFaq2027(entree(html)));
    expect(h).toContain('<a href="/fr/journee-ia">Journée IA</a>');
    expect(h).toContain("<ul><li>Une puce</li></ul>");
    expect(h).toContain('<a href="/fr/appel">l’appel</a>');
  });
});
