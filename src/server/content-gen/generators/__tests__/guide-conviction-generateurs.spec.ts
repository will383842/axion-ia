/**
 * Guide de conviction : branchement des trois chemins de génération qui ne le portaient pas
 * (blog-from-rss, doctrine commune v7-phase8, ville-hub-copy) + règle « aucun chiffre sans source »
 * du prompt des cas d'usage par ville.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { composerSystemPromptBlogFromRss } from "../blog-from-rss";
import { composerSystemPromptPhase8 } from "../v7-phase8-shared";
import { composerSystemPromptVilleHub } from "../ville-hub-copy";
import { consigneLisibiliteV2 } from "../../brand/consigne-lisibilite";
import { getBrandVoiceForContentType } from "../../brand/brand-voice";
import { MARQUEUR_GUIDE_CONVICTION } from "../../brand/guide-conviction";

const ETEINT = { CONTENU_GUIDE_CONVICTION_V1: "false" };
const ALLUME = { CONTENU_GUIDE_CONVICTION_V1: "true" };
const compte = (s: string) => s.split(MARQUEUR_GUIDE_CONVICTION).length - 1;

describe("blog-from-rss", () => {
  it("éteint : identique à la valeur sans la couche", () => {
    const sans = composerSystemPromptBlogFromRss(ETEINT);
    expect(compte(sans)).toBe(0);
    expect(sans.endsWith(consigneLisibiliteV2("blog_from_rss", ETEINT))).toBe(true);
    expect(
      sans.endsWith(
        getBrandVoiceForContentType("blog_from_rss") +
          consigneLisibiliteV2("blog_from_rss", ETEINT),
      ),
    ).toBe(true);
  });
  it("allumé : marqueur exactement une fois, début inchangé", () => {
    const sans = composerSystemPromptBlogFromRss(ETEINT);
    const avec = composerSystemPromptBlogFromRss(ALLUME);
    expect(compte(avec)).toBe(1);
    expect(avec.startsWith(sans)).toBe(true);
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
});

describe("ville-hub-copy", () => {
  it("éteint : aucune trace de la couche, et prompt stable", () => {
    const sans = composerSystemPromptVilleHub(ETEINT);
    expect(compte(sans)).toBe(0);
    expect(composerSystemPromptVilleHub(ETEINT)).toBe(sans);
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
