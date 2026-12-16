// @vitest-environment node
import { describe, expect, it } from "vitest";

import { construireArbre, rendreImage } from "..";
import { RUBRIQUES, TOUCHES } from "../charte";
import { donneesIllustrationRubrique } from "../illustration-rubrique";
import { pairesDepuisArbre, SEUIL_CONTRASTE } from "../contraste";
import { rubriqueDeCategorie, urlIllustrationArticle } from "@/lib/seo/illustration-article";

describe("illustration de rubrique des articles", () => {
  it("chaque rubrique rend une carte article verte, lisible, sans repli sur la carte marque", async () => {
    for (const rubrique of RUBRIQUES) {
      const r = await construireArbre("article", donneesIllustrationRubrique(rubrique));
      expect(r.role).toBe("article");
      expect(r.alt).toContain("Axion-IA.com");
      expect(r.alt.toLowerCase()).not.toContain("réseau");
      for (const p of pairesDepuisArbre(r.arbre)) {
        expect(p.rapport, `${rubrique} : « ${p.texte} »`).toBeGreaterThanOrEqual(SEUIL_CONTRASTE);
      }
    }
  });

  it("la touche verte est celle de la charte (vert profond, jamais de bleu)", () => {
    expect(TOUCHES.vert.aplat).toBe("#1c5b38");
  });

  it("le rendu est un PNG 1200 × 675 de moins de 300 Ko", async () => {
    for (const rubrique of ["audit", "generale"] as const) {
      const rep = await rendreImage("article", donneesIllustrationRubrique(rubrique));
      const octets = Buffer.from(await rep.arrayBuffer());
      expect(octets.readUInt32BE(16)).toBe(1200);
      expect(octets.readUInt32BE(20)).toBe(675);
      expect(octets.length).toBeLessThan(300 * 1024);
    }
  });

  it("les catégories du blog pointent une illustration sous /api/og/", () => {
    expect(rubriqueDeCategorie("blog-audits-ia")).toBe("audit");
    expect(rubriqueDeCategorie(null)).toBe("generale");
    expect(urlIllustrationArticle("categorie-inconnue")).toBe("/api/og/article/generale");
  });
});
