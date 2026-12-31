/**
 * Gabarit « Questions-réponses » sur les anciens formats : corps sans titre « Questions fréquentes ».
 * La grille pointe vers les `<h2>` en questions, sinon vers les questions du champ FAQ affiché.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("next/image", () => ({
  default: (p: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={String(p.src)} alt={String(p.alt)} />
  ),
}));
vi.mock("next/link", () => ({
  default: (p: { href: string; className?: string; children?: ReactNode }) => (
    <a href={p.href} className={p.className}>
      {p.children}
    </a>
  ),
}));

import { CorpsArticle2027 } from "@/app/[locale]/blog/_v2027/CorpsArticle";
import { propsExempleArticle } from "@/app/[locale]/blog/apercu-gabarit/[gabarit]/exemple-article";
import { defautsAncres, morceauxPerdus } from "./_sans-perte";

const rendre = (html: string, faqItems: Array<{ question: string; answer: string }> = []) =>
  renderToStaticMarkup(
    <CorpsArticle2027
      {...propsExempleArticle("faq")}
      html={html}
      sommaire={[]}
      essentiel={null}
      faqItems={faqItems}
      faqSansJsonLd={false}
    />,
  );
const corps = (h: string) => /<article[\s\S]*<\/article>/.exec(h)![0];
const grille = (h: string) => /<section class="g-qs"[\s\S]*?<\/section>/.exec(h)?.[0] ?? "";
const champ = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    question: `Question du champ ${i + 1} ?`,
    answer: `Réponse du champ numéro ${i + 1}, assez longue pour être affichée.`,
  }));
const TITRES =
  "<p>Introduction de l’ancien article.</p>" +
  '<h2 id="par-ou">Par où commencer ?</h2><p>Réponse une.</p>' +
  "<h2>Quel budget prévoir&nbsp;?</h2><p>Réponse deux.</p>" +
  '<h2 id="qui">Qui doit s’en charger ?</h2><p>Réponse trois.</p>' +
  "<h2>Pour conclure</h2><p>Dernier mot.</p>";

describe("(a) des <h2> en questions", () => {
  const h = rendre(TITRES);

  it("grille « Les 3 questions » vers les ancres réelles, feuille de la FAQ, texte intact", () => {
    expect(grille(h)).toContain("Les 3 questions");
    expect(grille(h)).toContain('href="#par-ou"');
    expect(grille(h)).toContain('href="#qui"');
    expect([...grille(h).matchAll(/<li>/g)]).toHaveLength(3);
    expect(h).toContain("blog-gabarit-faq");
    expect(morceauxPerdus(TITRES, h)).toEqual([]);
    expect(defautsAncres(h)).toEqual({ orphelins: [], doublons: [] });
    expect(corps(h).indexOf("Introduction de l’ancien")).toBeLessThan(corps(h).indexOf("g-qs"));
  });

  it("deux titres en question ne suffisent pas", () => {
    expect(
      grille(rendre("<h2>Un ?</h2><p>a.</p><h2>Deux ?</h2><p>b.</p><h2>Fin</h2><p>c.</p>")),
    ).toBe("");
  });
});

describe("(b) les questions du champ FAQ", () => {
  const html = "<p>Intro.</p><h2>Le contexte</h2><p>Texte.</p>";
  const h = rendre(html, champ(4));

  it("grille vers les questions affichées, qui portent une ancre ; une seule FAQ", () => {
    expect(grille(h)).toContain("Les 4 questions");
    for (let i = 1; i <= 4; i++) {
      expect(grille(h)).toContain(`href="#faq-q-${i}"`);
      expect(h).toContain(`id="faq-q-${i}"`);
    }
    expect(h.split("Vos ")).toHaveLength(2);
    expect(h).not.toContain('class="g-qn"');
    expect(h.split('"FAQPage"')).toHaveLength(2);
    expect(morceauxPerdus(html, h)).toEqual([]);
    expect(defautsAncres(h)).toEqual({ orphelins: [], doublons: [] });
  });

  it("moins de trois questions : l'Analyse, sans grille ni ancre ajoutée", () => {
    const deux = rendre(html, champ(2));
    expect(grille(deux)).toBe("");
    expect(deux).not.toContain('id="faq-q-');
    expect(deux).toContain("blog-gabarit-analyse");
  });
});
