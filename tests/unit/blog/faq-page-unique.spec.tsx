// @vitest-environment node
/**
 * Un seul FAQPage par article de blog, quel que soit le recouvrement entre la FAQ du corps
 * et `faqJson` : 0, partiel (1 sur 3), total.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ArticleFaq } from "@/components/content-gen/ArticleFaq";
import { faqPageUnique } from "@/components/content-gen/faq-page-unique";

const corps = `<h2>Intro</h2><h2>Questions fréquentes</h2>
<h3>Combien coûte un audit IA ?</h3><p>Entre deux et cinq jours selon la taille de l'équipe.</p>
<h3>Faut-il des données propres ?</h3><p>Non, l'audit sert justement à les évaluer.</p>`;
const Q = (question: string) => ({
  question,
  answer: `<p>Réponse à « ${question} » détaillée.</p>`,
});
const A = Q("Combien coûte un audit IA ?");
const B = Q("Faut-il des données propres ?");
const C = Q("Et la formation ?");
const D = Q("Quels outils ?");

const nbFaqPage = (h: string) => (h.match(/"@type":"FAQPage"/g) ?? []).length;
const questionsLd = (ld: unknown) =>
  ((ld as { mainEntity: { name: string }[] }).mainEntity ?? []).map((m) => m.name);

/** Rendu complet tel que la page l'assemble : ArticleFaq + le FAQPage de la page. */
function rendre(faqJson: ReturnType<typeof Q>[], html: string | null) {
  const { restantes, jsonLd } = faqPageUnique(faqJson, html);
  const accordeon = renderToStaticMarkup(
    <ArticleFaq items={restantes} locale="fr" variante="v2" sansJsonLd={jsonLd !== null} />,
  );
  const page = jsonLd ? JSON.stringify(jsonLd) : "";
  return { restantes, jsonLd, total: nbFaqPage(accordeon + page) };
}

describe("FAQPage unique (corps + questions restantes)", () => {
  it("recouvrement 0 : le corps a sa FAQ, faqJson est entièrement ajouté, un seul FAQPage", () => {
    const r = rendre([C, D], corps);
    expect(r.restantes).toHaveLength(2);
    expect(r.total).toBe(1);
    expect(questionsLd(r.jsonLd)).toHaveLength(4);
  });

  it("recouvrement partiel (1 sur 3) : questions du corps + les 2 restantes, un seul FAQPage", () => {
    const r = rendre([A, C, D], corps);
    expect(r.restantes.map((i) => i.question)).toEqual([C.question, D.question]);
    expect(r.total).toBe(1);
    expect(questionsLd(r.jsonLd)).toEqual([A.question, B.question, C.question, D.question]);
  });

  it("recouvrement total : rien à afficher, le FAQPage vient du corps, une seule fois", () => {
    const r = rendre([A, B], corps);
    expect(r.restantes).toHaveLength(0);
    expect(r.total).toBe(1);
    expect(questionsLd(r.jsonLd)).toHaveLength(2);
  });

  it("corps sans FAQ : ArticleFaq émet seul le sien, la page n'en ajoute pas", () => {
    const r = rendre([C, D], "<h2>Intro</h2><p>Texte.</p>");
    expect(r.jsonLd).toBeNull();
    expect(r.total).toBe(1);
  });

  it("aucune trace de la persona dans le FAQPage réuni", () => {
    expect(JSON.stringify(rendre([A, C], corps).jsonLd).toLowerCase()).not.toContain("manon");
  });
});
