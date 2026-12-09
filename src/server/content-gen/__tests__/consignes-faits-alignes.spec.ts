// Consignes des générateurs de contenu alignées sur les faits de référence (fiche corr-generateurs).

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { BRAND } from "@/lib/brand";
import { BLOC_POSITIONNEMENT } from "../brand/positionnement";
import { construireFicheJourneeIA } from "../knowledge/journee-ia-fiche";

const lire = (chemin: string): string => readFileSync(join(process.cwd(), chemin), "utf8");

const FICHIERS = [
  "src/server/content-gen/brand/positionnement.ts",
  "src/server/content-gen/kb/implementations.ts",
  "src/server/content-gen/kb/sites-web-augmentes.ts",
  "src/content/knowledge/sector-entries/commerce-logistique.ts",
  "src/server/content-gen/quality/file-maj-articles-io.ts",
  "src/server/content-gen/quality/benefit-judge-llm.ts",
  "src/server/content-gen/chaine/analyse-hebdo/analyste.ts",
  "src/server/content-gen/quality/relecture-journee-ia.ts",
  "src/server/content-gen/knowledge/journee-ia-fiche.ts",
  "src/server/editorial/referentiels/conformite.ts",
] as const;

describe("consignes des générateurs : faits alignés", () => {
  it("le positionnement lit le slogan de BRAND et n'impose plus de durée d'audit", () => {
    expect(BLOC_POSITIONNEMENT).toContain(BRAND.sloganFr);
    expect(BLOC_POSITIONNEMENT).not.toMatch(/deux à quatre heures/i);
    expect(BLOC_POSITIONNEMENT).not.toMatch(/4 heures/);
    expect(lire("src/server/content-gen/brand/positionnement.ts")).not.toContain(
      "Le partenaire IA de bout en bout des PME",
    );
  });

  it.each(FICHIERS)("%s : aucun « 4 470 », durée de projet chiffrée ni public unique", (f) => {
    const t = lire(f);
    expect(t).not.toMatch(/4[\s  ]?470/);
    expect(t).not.toMatch(/deux à quatre heures/i);
    expect(t).not.toMatch(/\d+ à \d+ semaines|\(\d semaines?\)/);
    expect(t).not.toMatch(/«\s*TPE et PME\s*» dans le texte/);
    expect(t).not.toMatch(/\?\? 1490/);
  });

  it("la relecture n'a plus de repli de prix ni de multiplicateur en dur", () => {
    const t = lire("src/server/content-gen/quality/relecture-journee-ia.ts");
    expect(t).not.toMatch(/\?\?\s*1490/);
    expect(t).not.toMatch(/PRIX_HT \* 3/);
    expect(t).toContain("MULTIPLE_GARANTIE");
  });

  it("la fiche Journée IA donne le déroulé sans heure, et la garantie sans montant", () => {
    const fiche = construireFicheJourneeIA();
    expect(fiche).toContain("Audit le matin");
    expect(fiche).not.toMatch(/\d\s?h\b/);
    expect(fiche).not.toMatch(/4[\s  ]?470/);
  });
});
