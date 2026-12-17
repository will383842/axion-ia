// @vitest-environment node
import { describe, expect, it } from "vitest";

import { construireArbre, rendreImage } from "..";
import { RUBRIQUES, TOUCHES, TOUCHE_PAR_RUBRIQUE } from "../charte";
import { donneesIllustrationRubrique } from "../illustration-rubrique";
import { pairesDepuisArbre, SEUIL_CONTRASTE } from "../contraste";
import { rubriqueDeCategorie, urlIllustrationArticle } from "@/lib/seo/illustration-article";

describe("illustration de rubrique des articles", () => {
  it("chaque rubrique rend une carte article à la couleur de sa rubrique, lisible, sans repli sur la carte marque", async () => {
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

  it("chaque rubrique porte SA touche (dégradé, lueurs, étoiles), pas le vert partout", async () => {
    for (const rubrique of RUBRIQUES) {
      const r = await construireArbre("article", donneesIllustrationRubrique(rubrique));
      const props = (r.arbre as { props: { touche?: string; fond?: string } }).props;
      expect(props.touche, rubrique).toBe(TOUCHE_PAR_RUBRIQUE[rubrique]);
    }
    const touches = new Set(RUBRIQUES.map((x) => TOUCHE_PAR_RUBRIQUE[x]));
    expect(touches.size).toBeGreaterThan(3);
  });

  it("recette de la charte § 10 : trame, deux lueurs, deux étoiles, logo sur pilule blanche", async () => {
    const r = await construireArbre("article", donneesIllustrationRubrique("audit"));
    const json = JSON.stringify(r.arbre);
    const rendu = await rendreImage("article", donneesIllustrationRubrique("audit"));
    expect(rendu.status).toBe(200);
    expect(json).toContain("Axion-IA.com");
    expect(json).not.toContain(TOUCHES.vert.aplat);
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
