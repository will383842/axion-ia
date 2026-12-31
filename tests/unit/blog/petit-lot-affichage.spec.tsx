/**
 * Trois corrections d'affichage : inversions « -t-il » insécables, Systeme.io jamais après le début de la
 * FAQ, indice de défilement des tableaux simples au téléphone.
 */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { inversionInsecable, inversionInsecableHtml } from "@/components/typo/inversion-insecable";
import {
  CorpsGabarit2027,
  preparerCorps2027,
} from "../../../src/app/[locale]/blog/_v2027/corps-gabarit";

const SPAN = (m: string) => `<span class="whitespace-nowrap">${m}</span>`;
const corps = (html: string) =>
  preparerCorps2027({ blocs: [{ type: "html", html }], gabarit: "analyse", titres: [] });
const rendu = (html: string) =>
  renderToStaticMarkup(
    <CorpsGabarit2027 corps={corps(html)} finom={null} systeme={null} avecEncarts={false} />,
  );

describe("inversions insécables", () => {
  it("enveloppe le groupe sans changer un caractère", () => {
    const q = "Combien coûte-t-il, et qu’appelle-t-on ainsi ?";
    const h = renderToStaticMarkup(<>{inversionInsecable(q)}</>);
    expect(h).toContain(SPAN("coûte-t-il"));
    expect(h).toContain(SPAN("qu’appelle-t-on"));
    expect(h.replace(/<[^>]*>/g, "")).toBe(q);
    expect(inversionInsecable("Un titre simple")).toBe("Un titre simple");
  });

  it("dans le corps : le texte des titres seulement, ni attribut ni paragraphe", () => {
    const h = inversionInsecableHtml('<h2 id="coute-t-il">Coûte-t-il ?</h2><p>Coûte-t-il ?</p>');
    expect(h).toBe(`<h2 id="coute-t-il">${SPAN("Coûte-t-il")} ?</h2><p>Coûte-t-il ?</p>`);
  });

  it("l'article l'applique à ses titres", () => {
    expect(rendu('<h2 id="s">Combien coûte-t-il ?</h2><p>Texte.</p>')).toContain(
      SPAN("coûte-t-il"),
    );
  });

  it("les pages sites web et les gabarits 2027 passent leurs questions par la règle", () => {
    for (const [f, motif] of [
      ["sites-web-augmentes/_v2027/Corps.tsx", "inversionInsecable(q.q)"],
      ["blog/_v2027/CorpsArticle.tsx", "inversionInsecable(p.titre)"],
      ["blog/_v2027/nv.tsx", "inversionInsecable(x.q)"],
      ["blog/_v2027/gabarits/faq.tsx", "inversionInsecable(q)"],
    ] as const) {
      expect(readFileSync(`src/app/[locale]/${f}`, "utf8"), f).toContain(motif);
    }
  });
});

describe("Systeme.io et la FAQ", () => {
  const texte = (mots: number) => `<p>${"mot ".repeat(mots)}</p>`;
  const h2 = (t: string, mots: number) => `<h2>${t}</h2>${texte(mots)}`;
  // Début court (trop près de l'autre encart), longue FAQ, longue fin : la place la plus tardive
  // tombait entre la dernière question et la fin de l'article.
  const html =
    texte(20) +
    h2("Un", 20) +
    h2("Deux", 20) +
    h2("Trois", 600) +
    h2("Questions fréquentes", 500) +
    h2("Pour finir", 600);

  it("ne tombe jamais après le début de la FAQ", () => {
    const c = corps(html);
    const faq = c.unites.findIndex((u) => u.source.includes("Questions fréquentes"));
    expect(faq).toBeGreaterThan(0);
    expect(c.placement.systemeApres).not.toBeNull();
    expect(c.placement.systemeApres!).toBeLessThan(faq);
  });
});

describe("tableaux simples au téléphone", () => {
  it("portent l'ombre de défilement, sans toucher les tableaux déjà habillés", () => {
    const css = readFileSync("public/refonte/pages/blog.css", "utf8");
    expect(css).toMatch(
      /@media\(max-width:767px\)\{\.p27 \.bgp \.a-txt table:not\(\.cmp-tab table\):not\(\.g-tab table\)\{background:[^}]*no-repeat local,[^}]*no-repeat scroll,/,
    );
  });
});
