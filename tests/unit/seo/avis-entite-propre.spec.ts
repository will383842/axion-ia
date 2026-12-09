import { describe, expect, it } from "vitest";
import { buildReviewJsonLd, SITE_URL } from "@/lib/seo";

const base = { authorName: "A", ratingValue: 5, reviewBody: "Bien." };

describe("avis : l'entité notée a son propre @id", () => {
  it("l'Organization garde /#organization", () => {
    const n = buildReviewJsonLd({
      ...base,
      itemReviewed: { type: "Organization", name: "Axion-IA" },
    });
    expect(n["@id"]).toBe(`${SITE_URL}/#organization`);
  });

  it.each(["Product", "Course", "Service"] as const)(
    "un %s porte son @id, jamais /#organization",
    (type) => {
      const n = buildReviewJsonLd({
        ...base,
        itemReviewed: { type, name: "X", entityId: `${SITE_URL}/fr/page#offre` },
      });
      expect(n["@type"]).toBe(type);
      expect(n["@id"]).toBe(`${SITE_URL}/fr/page#offre`);
      expect(JSON.stringify(n["@id"])).not.toContain("/#organization");
    },
  );

  it("refuse un Product sans @id propre ou posé sur /#organization", () => {
    expect(() =>
      buildReviewJsonLd({ ...base, itemReviewed: { type: "Product", name: "X" } }),
    ).toThrow();
    expect(() =>
      buildReviewJsonLd({
        ...base,
        itemReviewed: { type: "Product", name: "X", entityId: `${SITE_URL}/#organization` },
      }),
    ).toThrow();
  });
});
