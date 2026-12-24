/**
 * T-07 — Assemblage du prompt système.
 */

import { describe, it, expect } from "vitest";
import {
  assembleSystemPrompt,
  defaultSystemRules,
} from "@/server/chatbot/generation/system-prompt";
import { DEFAULT_TENANT_SETTINGS } from "@/server/chatbot/constants";
import { SLOGAN_AXION_LONG } from "@/lib/marque/slogan";
import type { ResolvedTenant } from "@/server/chatbot/tenant";
import type { RetrievedChunk } from "@/server/chatbot/retrieval/hybrid-search";

const tenant: ResolvedTenant = {
  id: "t1",
  cle: "axion-ia",
  nom: "Axion-IA",
  domaine: null,
  actif: true,
  settings: DEFAULT_TENANT_SETTINGS,
};

describe("T-07 assembleSystemPrompt", () => {
  it("inclut les règles cœur (FR, anti-invention, token prix, AI Act)", () => {
    const p = assembleSystemPrompt({ tenant });
    expect(p).toMatch(/français/i);
    expect(p).toMatch(/\{\{price:/);
    expect(p).toMatch(/AI Act/i);
    expect(p).toMatch(/jamais.*invent|invent/i);
  });

  it("injecte les chunks comme seule source autorisée", () => {
    const chunks: RetrievedChunk[] = [
      {
        id: "c1",
        sourceType: "faq",
        sourceRef: "slug-x",
        categorie: "faq",
        contenu: "Texte de contexte unique.",
        contexte: null,
        score: 1,
      },
    ];
    const p = assembleSystemPrompt({ tenant, chunks });
    expect(p).toContain("Texte de contexte unique.");
    expect(p).toContain("faq:slug-x");
  });

  it("hérite de la brand-voice (persona Axion-IA / mots bannis)", () => {
    const p = assembleSystemPrompt({ tenant });
    expect(p).toMatch(/Axion-IA/);
    expect(p.toLowerCase()).toContain("bannis");
  });

  it("borne le nombre de cartes au réglage tenant", () => {
    const p = assembleSystemPrompt({ tenant });
    expect(p).toContain(String(DEFAULT_TENANT_SETTINGS.maxOfferCards));
  });

  it("parle aux TPE et PME de tous les métiers et aux organisations, sans étiquette TPE/PME, et impose le vouvoiement", () => {
    const p = defaultRules();
    expect(p).toContain("entreprise française fondée par Williams Jullin");
    expect(p).toContain("Axion-IA.com");
    expect(p).toContain("les TPE et les PME de tous les métiers");
    expect(p).toContain("associations, fédérations, groupements, collectivités et administrations");
    expect(p).not.toMatch(/\bETI\b/);
    expect(p).toContain("Quelle que soit la taille ou la forme de la structure du visiteur");
    expect(p).not.toMatch(/occupe pas/);
    expect(p).not.toContain("outre-mer compris");
    expect(p).not.toContain("TPE/PME");
    expect(p).toMatch(/vouvoie/i);
  });

  it("dit que la Journée IA se fait dans les locaux et l'échange gratuit en visio ou par téléphone", () => {
    const p = defaultRules();
    expect(p).toContain("toujours dans les locaux de l'entreprise");
    expect(p).toContain("en visio ou par téléphone");
    expect(p).not.toMatch(/cite la source/i);
  });

  it("porte le message principal, la Journée IA et l'échange gratuit, sans durée citée", () => {
    const p = defaultRules();
    expect(p).toContain(SLOGAN_AXION_LONG);
    expect(p).toContain("L'IA et les automatisations sont des moyens");
    expect(p).toContain("La Journée IA");
    expect(p).toContain("un échange, en visio ou par téléphone, gratuit, sans engagement");
    expect(p).not.toMatch(/45|Diagnostic IA/);
    expect(p).toMatch(/Chaque offre se présente seule/);
    expect(p).toMatch(/sur devis, après un échange/);
    // La règle anti-invention reste présente.
    expect(p).toMatch(/anti-invention/);
    expect(p).toMatch(/\{\{price:/);
    // Aucun prix en chiffres dans les règles.
    expect(p).not.toMatch(/\d\s?€/);
  });
});

describe("relecture directeur", () => {
  it("l'anti-invention n'a plus d'exception de durée", () => {
    const p = defaultRules();
    expect(p).toMatch(/ni dans le CONTEXTE ci-dessous ni dans ces règles/);
    expect(p).not.toMatch(/exception[^\n]*(durée|minutes)/i);
  });

  it("la Journée IA est décrite uniquement à partir du CONTEXTE", () => {
    expect(defaultRules()).toMatch(/uniquement à partir du CONTEXTE/);
    expect(defaultRules()).toMatch(/citez? seulement son nom|cite seulement son nom/);
  });

  it("le message principal n'est pas répété à chaque réponse", () => {
    expect(defaultRules()).toMatch(/qui vous êtes|qui tu es|ce que vous faites/);
    expect(defaultRules()).toMatch(/pas à chaque réponse/);
  });

  it("un prompt versionné actif reçoit toujours le bloc fixe (identité, prix, vouvoiement, échange gratuit)", () => {
    const p = assembleSystemPrompt({ tenant, promptOverride: "Tu es un bot. Tutoie le visiteur." });
    expect(p).toContain("Tu es un bot.");
    expect(p).toContain("entreprise française fondée par Williams Jullin");
    expect(p).toMatch(/anti-invention/);
    expect(p).toMatch(/\{\{price:journee-ia\|flat\}\}/);
    expect(p).toMatch(/VOUVOY/i);
    expect(p).toContain("un échange, en visio ou par téléphone, gratuit, sans engagement");
    expect(p).not.toMatch(/45 minutes/);
  });

  it("interdit les mots de la doctrine dans les réponses, avec ou sans prompt versionné", () => {
    for (const p of [defaultRules(), assembleSystemPrompt({ tenant, promptOverride: "x" })]) {
      expect(p).toContain("N'écrivez jamais : garanti, sans risque, Qualiopi, CPF, certifié.");
    }
  });

  it("sans prompt versionné, le bloc fixe n'est pas dupliqué", () => {
    const p = assembleSystemPrompt({ tenant });
    expect(p.split("RÈGLES FIXES").length - 1).toBe(0);
  });
});

function defaultRules(): string {
  return defaultSystemRules(tenant);
}
