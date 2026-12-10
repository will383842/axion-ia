import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { BRAND } from "@/lib/brand";
import {
  ensureArticleMetaTitle,
  fautesDeTitre,
  verifierTitreFinal,
  TITRES_LONGS_AUTORISES,
} from "@/lib/seo";

describe("garde-titre", () => {
  it("le suffixe est dérivé de BRAND.name, plus écrit en dur", () => {
    const src = readFileSync("src/lib/seo.ts", "utf8");
    expect(src).toMatch(/TITLE_BRAND_SUFFIX = `\s·\s\$\{BRAND\.name\}`/);
    expect(src).not.toMatch(/TITLE_BRAND_SUFFIX = " · Axion-IA"/);
  });

  it("un titre court d'article reçoit le suffixe de la marque", () => {
    expect(ensureArticleMetaTitle("Titre", "Titre")).toBe(`Titre${` · ${BRAND.name}`}`);
  });

  it("un titre sain n'a aucune faute", () => {
    expect(fautesDeTitre("Formation IA · Axion-IA")).toEqual([]);
  });

  it("refuse deux séparateurs, deux marques, un autre séparateur, plus de 60 caractères", () => {
    expect(fautesDeTitre("A · B · Axion-IA").length).toBeGreaterThan(0);
    expect(fautesDeTitre("Axion-IA · A · Axion-IA").length).toBeGreaterThan(0);
    expect(fautesDeTitre("A — B").length).toBeGreaterThan(0);
    expect(fautesDeTitre("x".repeat(61)).length).toBeGreaterThan(0);
  });

  it("avertit sans lever hors production, et la liste blanche est vide au départ", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(() => verifierTitreFinal("x".repeat(61))).not.toThrow();
    expect(warn).toHaveBeenCalledTimes(1);
    verifierTitreFinal("Court · Axion-IA");
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
    expect(TITRES_LONGS_AUTORISES.size).toBe(0);
  });
});
