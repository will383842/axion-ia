import { describe, expect, it } from "vitest";
import { computeSeoScore } from "../seo-score";

const base = {
  title: "Automatiser les devis en entreprise",
  metaDescription: "m".repeat(150),
  bodyHtml: "<h2>a</h2>",
  primaryKeyword: "automatiser les devis",
  hasPageH1: true,
};
const motCle = (body: number, blog: boolean) => {
  const r = computeSeoScore({
    ...base,
    bodyText: Array.from({ length: body }, () => "automatiser les devis").join(" ") + " x",
    ...(blog ? { motCleNaturel: true } : {}),
  });
  return r.breakdown.find((c) => c.criterion.startsWith("Primary KW"))!.got;
};

describe("mot-clé dans le corps : 1 occurrence pour le blog, 3 pour les autres types", () => {
  it("body=0 : jamais les 4 points du corps", () => {
    expect(motCle(0, true)).toBe(8);
    expect(motCle(0, false)).toBe(8);
  });
  it("body=1 : suffit pour le blog, pas pour les autres types", () => {
    expect(motCle(1, true)).toBe(12);
    expect(motCle(1, false)).toBe(8);
  });
  it("body=3 : suffit partout", () => {
    expect(motCle(3, true)).toBe(12);
    expect(motCle(3, false)).toBe(12);
  });
});
