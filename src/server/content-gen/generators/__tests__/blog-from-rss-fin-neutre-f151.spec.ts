import { describe, expect, it } from "vitest";
import { getBrandVoiceForContentType } from "../../brand/brand-voice";
import { composerSystemPromptBlogFromRss, SYSTEM_PROMPT_BASE } from "../blog-from-rss";

describe("F151 : fin neutre des actualités", () => {
  // « accompagnements » (règle de prix partagée) reste permis : seul le verbe commercial est visé.
  it("la consigne ne contient plus de phrase commerciale ni d'adresse e-mail", () => {
    expect(SYSTEM_PROMPT_BASE).not.toMatch(/\baccompagne\b/i);
    expect(SYSTEM_PROMPT_BASE).not.toContain("contact@");
  });

  it("la consigne de fin ne renvoie ni à un appel à nous écrire ni au site", () => {
    const fin = SYSTEM_PROMPT_BASE.split("\n").find((l) => l.startsWith("- Fin d'article")) ?? "";
    expect(fin).not.toBe("");
    // La fin interdit ces éléments (« aucun lien de contact ») : on vérifie qu'elle ne les demande pas.
    expect(fin).not.toMatch(/contactez/i);
    expect(fin).not.toMatch(/axion-ia\.com/i);
  });

  it("aucune consigne ne demande un « angle Axion-IA »", () => {
    expect(SYSTEM_PROMPT_BASE).not.toMatch(/angle[^.\n]{0,40}Axion-IA/i);
    expect(SYSTEM_PROMPT_BASE).not.toMatch(/prisme Axion-IA/i);
  });

  it("l'ordre des trois H2 de fin est écrit sans ambiguïté", () => {
    const i1 = SYSTEM_PROMPT_BASE.indexOf("« Ce que ça change pour vous »");
    const i2 = SYSTEM_PROMPT_BASE.indexOf("« Notre recommandation »");
    const i3 = SYSTEM_PROMPT_BASE.indexOf("« Ce que ça change pour votre organisation »");
    expect(i1).toBeGreaterThan(-1);
    expect(i2).toBeGreaterThan(i1);
    expect(i3).toBeGreaterThan(i2);
    expect(SYSTEM_PROMPT_BASE).toMatch(/TOUT DERNIER <h2>/);
  });

  it("la consigne demande le paragraphe « Ce que ça change pour votre organisation »", () => {
    expect(SYSTEM_PROMPT_BASE).toContain("Ce que ça change pour votre organisation");
  });

  it("prompt complet avec lisibilité V2 active : la fin neutre prime sur les points 8 et 9 du bloc commun", () => {
    const complet = composerSystemPromptBlogFromRss({ CONTENU_LISIBILITE_V2: "true" });
    const voix = getBrandVoiceForContentType("blog_from_rss");
    const ligneActu = complet.split("\n").find((l) => l.startsWith("Type actualité")) ?? "";
    expect(ligneActu).toContain("par exception aux points 8 et 9");
    expect(ligneActu).toContain("Ce que ça change pour votre organisation");
    expect(ligneActu).not.toMatch(/Diagnostic IA|Journée IA/i);
    expect(complet).not.toContain("contact@");
    expect(voix).not.toMatch(/Diagnostic IA|contact@|Par où commencer/i);
  });
});
