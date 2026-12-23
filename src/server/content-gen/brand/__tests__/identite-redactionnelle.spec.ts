/**
 * Lot R6 (audit d'harmonie du 08/11/2026, décisions n°16 et vouvoiement) :
 *  - « Manon » est une PLUME IA DÉCLARÉE (assistance IA générative supervisée),
 *    jamais « experte IA chez Axion-IA », jamais une personne de l'équipe ;
 *  - le texte écrit pour le lecteur est au VOUVOIEMENT.
 */
import { describe, it, expect } from "vitest";
import {
  BRAND_VOICE_AXION_IA,
  getBrandVoiceForContentType,
  injectBrandVoice,
} from "../brand-voice";
import { INTERNAL_EXPERTS, SIGNATURE_AVIS, buildExpertQuote } from "../expert-bank";

const TYPES = [
  "blog_article",
  "blog_from_rss",
  "comparison",
  "qa_derived",
  "guide_pilier",
  "type_inconnu",
];

describe("Identité rédactionnelle : auteur Williams Jullin, aucune persona prénommée (C28)", () => {
  it.each(TYPES)("%s : le bloc n'introduit aucune persona prénommée", (t) => {
    const bloc = getBrandVoiceForContentType(t);
    expect(bloc.replace(/ni « Manon », ni un autre/, "")).not.toMatch(/Auteur : Manon/);
    expect(bloc).not.toMatch(/Signature : "L'équipe/);
    expect(bloc).toMatch(/Williams Jullin/);
    expect(bloc).toMatch(/Axion-IA\.com/);
    expect(bloc).not.toMatch(/experte/i);
  });

  it("le bloc par défaut interdit prénom de persona, signature de fin et « Axion-IA » seul", () => {
    const bloc = injectBrandVoice("x");
    expect(bloc).toMatch(/AUCUN prénom de persona/);
    expect(bloc).toMatch(/aucune signature de fin/);
    expect(bloc).toMatch(/jamais « Axion-IA » seul/);
    expect(bloc).toMatch(/prime sur toute formulation précédente/);
  });

  it("la persona exportée déclare l'IA et ne dit plus « experte »", () => {
    expect(BRAND_VOICE_AXION_IA.persona).toMatch(/Manon/);
    expect(BRAND_VOICE_AXION_IA.persona).toMatch(/plume IA/);
    expect(BRAND_VOICE_AXION_IA.persona).not.toMatch(/experte/i);
    expect(BRAND_VOICE_AXION_IA.compliance.plumeIaDeclaree).toBe(true);
  });

  it("l'avis d'expert de Manon porte un titre qui déclare l'IA", () => {
    const manon = INTERNAL_EXPERTS.find((e) => e.key === "manon");
    expect(manon).toBeDefined();
    expect(manon!.title).not.toMatch(/experte/i);
    expect(manon!.title).toMatch(/IA/);
    expect(manon!.title).toMatch(/supervis/i);
    // Lot L3 : l'avis est signé de la marque, jamais d'une personne.
    expect(buildExpertQuote(manon!, "Un avis.")?.title).toBe(SIGNATURE_AVIS.title);
  });
});

describe("Vouvoiement imposé dans les prompts de génération", () => {
  it.each(TYPES)("%s : la consigne de vouvoiement est dans le bloc", (t) => {
    const bloc = getBrandVoiceForContentType(t);
    expect(bloc).toMatch(/VOUVOIEMENT/);
    expect(bloc).toMatch(/jamais « tu »/);
  });

  it("la persona exportée impose le vouvoiement (plus de « ni vouvoiement distant »)", () => {
    expect(BRAND_VOICE_AXION_IA.tone.formalLevel).toMatch(/vouvoiement/i);
    expect(BRAND_VOICE_AXION_IA.tone.formalLevel).not.toMatch(/ni vouvoiement/i);
    expect(BRAND_VOICE_AXION_IA.compliance.vouvoiement).toBe(true);
  });
});
