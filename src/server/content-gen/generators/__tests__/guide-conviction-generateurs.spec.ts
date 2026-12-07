/**
 * Guide de conviction : branchement des trois chemins de génération qui ne le portaient pas
 * (blog-from-rss, doctrine commune v7-phase8, ville-hub-copy) + règle « aucun chiffre sans source »
 * du prompt des cas d'usage par ville.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { composerSystemPromptBlogFromRss, SYSTEM_PROMPT_BASE } from "../blog-from-rss";
import { composerSystemPromptPhase8 } from "../v7-phase8-shared";
import { composerSystemPromptVilleHub, VILLE_HUB_SYSTEM_PROMPT } from "../ville-hub-copy";
import { consigneJourneeIAForcee } from "../../knowledge/journee-ia-fiche";
import { consigneLisibiliteV2 } from "../../brand/consigne-lisibilite";
import { getBrandVoiceForContentType } from "../../brand/brand-voice";
import { MARQUEUR_LISIBILITE_V2 } from "../../brand/consigne-lisibilite";
import { MARQUEUR_GUIDE_CONVICTION } from "../../brand/guide-conviction";

const ETEINT = { CONTENU_GUIDE_CONVICTION_V1: "false" };
const ALLUME = { CONTENU_GUIDE_CONVICTION_V1: "true" };
const LISIB_ET_CONVICTION = {
  CONTENU_LISIBILITE_V2: "true",
  CONTENU_GUIDE_CONVICTION_V1: "true",
};
/** Le marqueur de conviction arrive une fois, après le bloc de lisibilité. */
function verifieOrdre(prompt: string) {
  expect(compte(prompt)).toBe(1);
  expect(prompt).toContain(MARQUEUR_LISIBILITE_V2);
  expect(prompt.indexOf(MARQUEUR_GUIDE_CONVICTION)).toBeGreaterThan(
    prompt.lastIndexOf(MARQUEUR_LISIBILITE_V2),
  );
}
const compte = (s: string) => s.split(MARQUEUR_GUIDE_CONVICTION).length - 1;

describe("blog-from-rss", () => {
  it("éteint : identique à la valeur sans la couche", () => {
    const sans = composerSystemPromptBlogFromRss(ETEINT);
    expect(compte(sans)).toBe(0);
    expect(sans).toBe(`${SYSTEM_PROMPT_BASE}${consigneLisibiliteV2("blog_from_rss", ETEINT)}`);
  });
  it("allumé : marqueur exactement une fois, début inchangé", () => {
    const sans = composerSystemPromptBlogFromRss(ETEINT);
    const avec = composerSystemPromptBlogFromRss(ALLUME);
    expect(compte(avec)).toBe(1);
    expect(avec.startsWith(sans)).toBe(true);
  });
  it("lisibilité + conviction : conviction après lisibilité, une seule fois", () => {
    verifieOrdre(composerSystemPromptBlogFromRss(LISIB_ET_CONVICTION));
  });
});

describe("v7-phase8-shared", () => {
  const slug = "faq_standalone";
  const recalcule = `BASE\n\n${getBrandVoiceForContentType(slug)}${consigneLisibiliteV2(slug, ETEINT)}SUFFIXE`;
  it("éteint : identique à l'ancienne valeur recalculée sans la couche", () => {
    expect(composerSystemPromptPhase8("BASE", slug, "SUFFIXE", ETEINT)).toBe(recalcule);
  });
  it("allumé : marqueur exactement une fois", () => {
    const avec = composerSystemPromptPhase8("BASE", slug, "SUFFIXE", ALLUME);
    expect(compte(avec)).toBe(1);
    expect(avec.startsWith(recalcule)).toBe(true);
  });
  it("idempotent si la base porte déjà le marqueur", () => {
    const une = composerSystemPromptPhase8("BASE", slug, "", ALLUME);
    expect(compte(composerSystemPromptPhase8(une, slug, "", ALLUME))).toBe(1);
  });
  it("lisibilité + conviction : conviction après lisibilité, une seule fois", () => {
    verifieOrdre(composerSystemPromptPhase8("BASE", slug, "", LISIB_ET_CONVICTION));
  });
});

describe("ville-hub-copy", () => {
  it("éteint : aucune trace de la couche, et prompt stable", () => {
    const sans = composerSystemPromptVilleHub(ETEINT);
    expect(compte(sans)).toBe(0);
    expect(sans).toBe(
      `${VILLE_HUB_SYSTEM_PROMPT}\n\n${getBrandVoiceForContentType("landing_ville")}${consigneLisibiliteV2("landing_ville", ETEINT)}${consigneJourneeIAForcee()}`,
    );
  });
  it("lisibilité + conviction : conviction après lisibilité, une seule fois", () => {
    verifieOrdre(composerSystemPromptVilleHub(LISIB_ET_CONVICTION));
  });
  it("allumé : marqueur exactement une fois, début inchangé", () => {
    const sans = composerSystemPromptVilleHub(ETEINT);
    const avec = composerSystemPromptVilleHub(ALLUME);
    expect(compte(avec)).toBe(1);
    expect(avec.startsWith(sans)).toBe(true);
  });
});

describe("landing-ville-cas-usage : plus de gain chiffré demandé", () => {
  const src = readFileSync(join(__dirname, "..", "landing-ville-cas-usage.ts"), "utf8");
  it("l'ancienne formulation ne revient pas", () => {
    expect(src).not.toMatch(/Bénéfice mesurable/i);
    expect(src).not.toMatch(/Y% de productivité gagnée/);
    expect(src).not.toMatch(/X heures\/semaine récupérées/);
    expect(src).not.toMatch(/% productivité \(plausibles/);
    expect(src).not.toMatch(/fourchettes raisonnables/);
  });
  it("porte la règle du guide", () => {
    expect(src).toMatch(/Aucun chiffre sans source fournie/);
    expect(src).toMatch(/jamais un gain obtenu ou promis/);
  });
});
