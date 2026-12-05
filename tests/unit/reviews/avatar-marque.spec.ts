// Lot L2 (C3) — avatar automatique : déterministe, aux couleurs Axion-IA (terracotta), sans JS.
import { describe, expect, it } from "vitest";
import { avatarStyle } from "@/lib/reviews/avatar";

describe("avatar de marque", () => {
  it("même nom → même avatar", () => {
    expect(avatarStyle("Marie D.")).toEqual(avatarStyle("Marie D."));
  });
  it("jamais de bleu ou de vert : toutes les teintes sont dans la famille terracotta/sable", () => {
    for (const nom of ["a", "b", "Marie D.", "Paul M.", "Zoé L.", "x1", "x2", "x3", "x4"]) {
      const s = avatarStyle(nom);
      for (const hex of [s.from, s.to]) {
        const r = parseInt(hex.slice(1, 3), 16),
          g = parseInt(hex.slice(3, 5), 16),
          b = parseInt(hex.slice(5, 7), 16);
        expect(r).toBeGreaterThanOrEqual(g);
        expect(g).toBeGreaterThanOrEqual(b); // chaud : rouge ≥ vert ≥ bleu
      }
    }
  });
  it("plusieurs variantes de motif", () => {
    const variantes = new Set(Array.from({ length: 40 }, (_, i) => avatarStyle(`n${i}`).motif));
    expect(variantes.size).toBeGreaterThan(1);
  });
});
