import { describe, expect, it } from "vitest";
import {
  CONSIGNE_ANNONCE_ASSISTANT_TU,
  CONSIGNE_ANNONCE_ASSISTANT_VOUS,
  REGLES_FIXES,
  assembleSystemPrompt,
  defaultSystemRules,
} from "../system-prompt";
import { DEFAULT_TENANT_SETTINGS } from "@/server/chatbot/constants";
import type { ResolvedTenant } from "@/server/chatbot/tenant";

const tenant = {
  id: "t",
  cle: "axion-ia",
  nom: "Axion-IA.com",
  domaine: "axion-ia.com",
  settings: DEFAULT_TENANT_SETTINGS,
} as unknown as ResolvedTenant;

describe("transparence : l'assistant se dit automatique dès la première réponse", () => {
  it("les règles par défaut portent la consigne d'annonce", () => {
    const r = defaultSystemRules(tenant);
    expect(r).toContain(CONSIGNE_ANNONCE_ASSISTANT_TU);
    expect(r).toMatch(/dès ta première réponse/);
    expect(r).not.toMatch(/rappelle-le si on te le demande/);
  });

  it("REGLES_FIXES porte la même consigne", () => {
    expect(REGLES_FIXES).toContain(CONSIGNE_ANNONCE_ASSISTANT_VOUS);
  });

  it("un prompt versionné ne peut pas retirer la consigne", () => {
    const p = assembleSystemPrompt({ tenant, promptOverride: "Tu es un bot." });
    expect(p).toContain(CONSIGNE_ANNONCE_ASSISTANT_VOUS);
  });

  it("aucun montant en chiffres, aucun pourcentage, aucun nom interne n'est ajouté", () => {
    const p = defaultSystemRules(tenant) + REGLES_FIXES;
    expect(p).not.toMatch(/\d[\d\s .,]*\s?(€|euros?|%)/i);
    expect(p).not.toMatch(/indépendant|freelance|cabinet|Aucun gain/i);
  });

  it("nomme la marque « Axion-IA.com » et garde l'État et les administrations dans le public", () => {
    const p = defaultSystemRules(tenant) + REGLES_FIXES;
    expect(p).not.toMatch(/Axion-IA(?!\.com)/);
    expect(p).toContain("administrations et services de l'État");
  });
});
