/**
 * Aucune consigne de rédaction n'impose « PME » ou un pourcentage de public :
 * le public est toutes les organisations, chaque contenu écrit pour le public visé.
 * Garde aussi l'interdit « aucune promesse sur les marchés publics ».
 */
import { describe, it, expect } from "vitest";
import { BLOC_POSITIONNEMENT } from "../positionnement";
import { defaultSystemRules, REGLES_FIXES } from "@/server/chatbot/generation/system-prompt";
import { DEFAULT_TENANT_SETTINGS } from "@/server/chatbot/constants";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const RACINE = join(__dirname, "..", "..");
const R = ["chaine", "roles"].join("/");
const ROLES = ["commun", "redacteur", "editeur-forme", "collecteur-faits"];
const CONSIGNES = [
  ...ROLES.map((r) => `${R}/${r}.ts`),
  "knowledge/journee-ia-fiche.ts",
  "brand/consigne-lisibilite.ts",
  "brand/brand-voice.ts",
  "generators/barometer-insight.ts",
  "generators/qa-derived.ts",
  "reviewer/llm-judge.ts",
];

/** Imposer une taille : « dirigeants de PME », « petite ou moyenne entreprise », « environ 80 % ». */
const IMPOSE =
  /dirigeants? d['e]\s*(?:une\s+)?(?:PME|TPE|petite)|petites? (?:ou|et) moyennes? entreprises?|pour (?:des )?(?:dirigeants de )?PME et (?:de )?TPE|\b\d{2}\s?%\s*\)|environ\s+\d+\s?%|TPE et PME qui/i;

describe("public : aucune consigne de rédaction ne l'enferme", () => {
  for (const f of CONSIGNES) {
    it(`${f} n'impose ni « PME » ni pourcentage`, () => {
      const src = readFileSync(join(RACINE, f), "utf8");
      expect(src.match(IMPOSE)).toBeNull();
    });
  }
});

describe("aucune promesse sur les marchés publics ou les appels d'offres", () => {
  const phrase = "Aucune promesse sur les marchés publics ou les appels d'offres";
  it("règles de marque des rôles", () =>
    expect(readFileSync(join(RACINE, `${R}/commun.ts`), "utf8")).toContain(phrase));
  it("positionnement (lignes interdites)", () =>
    expect(BLOC_POSITIONNEMENT).toMatch(
      /aucune promesse sur les marchés publics ou les appels d'offres/i,
    ));
  it("chatbot : règles par défaut et règles fixes", () => {
    expect(
      defaultSystemRules({
        id: "t",
        cle: "axion-ia",
        nom: "Axion-IA",
        domaine: null,
        actif: true,
        settings: DEFAULT_TENANT_SETTINGS,
      }),
    ).toContain(phrase);
    expect(REGLES_FIXES).toContain(phrase);
  });
});
