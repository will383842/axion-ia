import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const seed = readFileSync("prisma/seeds/image-bank/seed-images.ts", "utf8");

describe("seed-images.ts protégé contre les doublons G9-3", () => {
  it("importe le module de redirections", () => {
    expect(seed).toMatch(/redirections-g9-3/);
    expect(seed).toMatch(/REDIRECTIONS_DOUBLONS/);
  });

  it("saute (continue) toute entrée dont cibleSlugGalerie(entry.slug) est non nul, avant l'upsert", () => {
    const iContinue = seed.indexOf("if (cibleSlugGalerie(entry.slug)) continue;");
    const iBoucle = seed.indexOf("for (const entry of IMAGE_ENTRIES)");
    const iUpsert = seed.indexOf("upsert(", iBoucle);
    expect(iBoucle).toBeGreaterThan(-1);
    expect(iContinue).toBeGreaterThan(iBoucle);
    expect(iUpsert).toBeGreaterThan(iContinue);
  });

  it("exclut les valeurs de REDIRECTIONS_DOUBLONS des orphelins désactivés", () => {
    const iKeep = seed.indexOf("const keep = new Set(");
    const iOrph = seed.indexOf("prisma.imageAsset.findMany", iKeep);
    expect(iKeep).toBeGreaterThan(-1);
    expect(seed.slice(iKeep, iOrph)).toMatch(/Object\.values\(REDIRECTIONS_DOUBLONS\)/);
  });
});
