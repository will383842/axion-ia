import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => (
    <a href={String(href)} {...r}>
      {children}
    </a>
  ),
}));

import { PRESTATIONS_HUB } from "../prestations-hub";
import { SectionFaq, SectionPrestations } from "../SectionsHub";

describe("finitions du hub : prestations et FAQ", () => {
  it("la Journée IA est la grande carte, avec « La porte d’entrée », sans Audit IA", () => {
    const html = renderToStaticMarkup(<SectionPrestations />);
    expect(html).toContain("La porte d’entrée");
    expect(html).toMatch(/<article class="tv">[\s\S]*<h3>Journée IA<\/h3>/);
    expect(html).toContain('href="/journee-ia"');
    expect(html).not.toContain("Audit IA");
    expect(PRESTATIONS_HUB.map((p) => p.pilule)).toEqual([
      "Journée IA",
      "Formations IA",
      "Intégration IA",
      "Coaching IA",
    ]);
    expect(html).not.toMatch(/€|\d\s?€/);
  });

  it("la première question est ouverte au chargement, pas les autres", () => {
    const html = renderToStaticMarkup(
      <SectionFaq
        items={[
          { question: "A ?", answer: "a" },
          { question: "B ?", answer: "b" },
        ]}
      />,
    );
    expect(html.match(/<details[^>]*>/g)?.map((d) => d.includes(" open"))).toEqual([true, false]);
  });
});
