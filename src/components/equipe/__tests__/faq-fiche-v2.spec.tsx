import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { FaqFiche } from "../FaqFiche";

const ITEMS = [
  { id: "q1", question: "Comment joindre Camille ?", answer: "Écrivez à Axion-IA.com." },
];

describe("FaqFiche (GAB-8)", () => {
  it("fiche v2 : details/summary sans titre Hn", () => {
    const h = renderToStaticMarkup(<FaqFiche items={ITEMS} questionsEnTitre={false} />);
    expect(h).toContain("<details");
    expect(h).toContain("<summary");
    expect(h).not.toMatch(/<h[1-6]/);
    expect(h).toContain("Comment joindre Camille ?");
    expect(h).toContain("data-faq-q");
  });

  it("par défaut : question en H3 (fiches v1 inchangées)", () => {
    expect(renderToStaticMarkup(<FaqFiche items={ITEMS} />)).toContain("<h3");
  });
});
