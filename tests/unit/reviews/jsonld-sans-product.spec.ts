// Lot L2 — plus aucun `Product` (ni `Course`) dans le balisage d'avis : l'entité notée
// est toujours l'Organisation (@id du site).
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { reviewToJsonLd } from "@/server/reviews/jsonld";

const avis = {
  id: "a1",
  slug: "s",
  authorFirstName: "Marie",
  authorLastInitial: "D.",
  rating: 4,
  comment: "Très bien.",
  offre: "formation",
  serviceLine: "interventions_formations",
  premierePublicationAt: new Date("2026-10-02T10:00:00Z"),
  publishedAt: new Date("2026-11-20T10:00:00Z"),
  createdAt: new Date("2026-09-01T10:00:00Z"),
} as never;

describe("JSON-LD d'avis", () => {
  it("l'entité notée est l'Organisation, avec son @id", () => {
    const ld = reviewToJsonLd(avis) as unknown as Record<string, unknown>;
    expect(ld["@type"]).toBe("Organization");
    expect(String(ld["@id"])).toMatch(/\/#organization$/);
    expect(JSON.stringify(ld)).not.toMatch(/Product|Course/);
  });
  it("la date publiée est la PREMIÈRE publication, pas la dernière mise à jour", () => {
    const ld = reviewToJsonLd(avis) as unknown as { review: { datePublished: string } };
    expect(ld.review.datePublished).toBe("2026-10-02T10:00:00.000Z");
  });
  it("les sources ne déclarent plus de type Product pour les avis", () => {
    const lignes = readFileSync("src/lib/reviews/service-lines.ts", "utf8");
    expect(lignes).not.toMatch(/itemType|"Product"/);
    const ld = readFileSync("src/server/reviews/jsonld.ts", "utf8");
    expect(ld).not.toMatch(/"Product"|serviceAggregateJsonLd/);
  });
});
