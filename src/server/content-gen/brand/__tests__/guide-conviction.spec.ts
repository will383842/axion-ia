import { afterEach, describe, expect, it, vi } from "vitest";
import { detecterInterdits } from "@/lib/contenu/interdits-publication";
import {
  avecConsigneConviction,
  CONSIGNE_CONVICTION,
  guideConvictionActif,
  MARQUEUR_GUIDE_CONVICTION,
} from "../guide-conviction";
import { injectBrandVoice } from "../brand-voice";

const ALLUME = { CONTENU_GUIDE_CONVICTION_V1: "true" };

function occurrences(texte: string, motif: string): number {
  return texte.split(motif).length - 1;
}

describe("guide de conviction : interrupteur", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("n'est actif que pour la valeur exacte « true »", () => {
    expect(guideConvictionActif({})).toBe(false);
    expect(guideConvictionActif({ CONTENU_GUIDE_CONVICTION_V1: "1" })).toBe(false);
    expect(guideConvictionActif({ CONTENU_GUIDE_CONVICTION_V1: "TRUE" })).toBe(false);
    expect(guideConvictionActif(ALLUME)).toBe(true);
  });

  it("éteint, le prompt est rendu tel quel", () => {
    expect(avecConsigneConviction("prompt de base", {})).toBe("prompt de base");
  });

  it("éteint, injectBrandVoice rend exactement la sortie existante (tous portées confondues)", () => {
    vi.stubEnv("CONTENU_GUIDE_CONVICTION_V1", "");
    for (const type of [undefined, "blog_article", "comparison", "guide_pilier", "qa_derived"]) {
      const sortie = injectBrandVoice("Système", type);
      expect(sortie).not.toContain(MARQUEUR_GUIDE_CONVICTION);
      // Un second appel sur la sortie ne change rien : même résultat qu'avant le branchement.
      expect(injectBrandVoice(sortie, type)).toBe(sortie);
    }
  });

  it("allumé, injectBrandVoice ajoute le bloc une seule fois, même rappelé", () => {
    vi.stubEnv("CONTENU_GUIDE_CONVICTION_V1", "true");
    const une = injectBrandVoice("Système", "blog_article");
    const deux = injectBrandVoice(une, "blog_article");
    expect(occurrences(une, MARQUEUR_GUIDE_CONVICTION)).toBe(1);
    expect(occurrences(deux, MARQUEUR_GUIDE_CONVICTION)).toBe(1);
    expect(deux).toBe(une);
  });

  it("allumé, le bloc vient après la lisibilité et la persona", () => {
    vi.stubEnv("CONTENU_GUIDE_CONVICTION_V1", "true");
    vi.stubEnv("CONTENU_LISIBILITE_V2", "true");
    const sortie = injectBrandVoice("Système", "blog_article");
    expect(sortie.indexOf("LISIBILITÉ ET VALEUR (V2)")).toBeGreaterThan(-1);
    expect(sortie.indexOf(MARQUEUR_GUIDE_CONVICTION)).toBeGreaterThan(
      sortie.indexOf("LISIBILITÉ ET VALEUR (V2)"),
    );
  });

  it("allumé, ajoute le bloc une seule fois, même après deux appels", () => {
    const une = avecConsigneConviction("base", ALLUME);
    expect(occurrences(avecConsigneConviction(une, ALLUME), MARQUEUR_GUIDE_CONVICTION)).toBe(1);
  });
});

describe("guide de conviction : contenu de la consigne", () => {
  it("ne contient aucun motif interdit de publication", () => {
    expect(
      detecterInterdits(CONSIGNE_CONVICTION, {
        actualite: false,
        financementPublicAutorise: false,
      }),
    ).toEqual([]);
  });

  it("reste courte (4 000 caractères au plus)", () => {
    expect(CONSIGNE_CONVICTION.length).toBeLessThanOrEqual(4000);
  });

  it.each(["Grenoble", "indépendant", "freelance", "générée par IA", "obligatoire", "cabinet"])(
    "ne contient pas « %s »",
    (mot) => {
      expect(CONSIGNE_CONVICTION.toLowerCase()).not.toContain(mot.toLowerCase());
    },
  );

  it("ne ferme aucun public", () => {
    for (const motif of [
      /PME seulement/i,
      /jamais ETI/i,
      /d['’]abord les PME/i,
      /uniquement les PME/i,
    ]) {
      expect(CONSIGNE_CONVICTION).not.toMatch(motif);
    }
    expect(CONSIGNE_CONVICTION).toMatch(/ETI/);
    expect(CONSIGNE_CONVICTION).toMatch(/administrations/);
  });

  it("n'écrit aucun montant en chiffres : le prix passe par le jeton", () => {
    expect(CONSIGNE_CONVICTION).not.toMatch(/\d[\d\s  ]*(€|EUR|euros)/i);
    expect(CONSIGNE_CONVICTION).toContain("{{price:journee-ia|flat}}");
  });

  it("ne contient rien d'interne (concurrents, absence de client, dépôt de plans)", () => {
    for (const motif of [
      /Will\b/,
      /aucun client/i,
      /concurrent\b.*relev/i,
      /\bplans?-prive\b/i,
      /guide\//,
    ]) {
      expect(CONSIGNE_CONVICTION).not.toMatch(motif);
    }
  });
});
