// Faits de référence dans les documents des apporteurs (fiche corr-apporteurs).
// Rien sur les abonnements ; les fiches clients restent éteintes.

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const lire = (chemin: string): string => readFileSync(join(RACINE, chemin), "utf8");

const FICHIERS = [
  "src/features/admin-imprimes/TrameEchangeApporteur.tsx",
  "src/features/apporteurs-reseau/fiches-rejoindre-textes.ts",
  "src/features/apporteurs-reseau/supports/fiches/journee-ia.ts",
  "src/features/apporteurs-reseau/supports/fiches/dirigeants.ts",
  "src/features/apporteurs-reseau/supports/fiches/services.ts",
  "src/features/apporteurs-reseau/supports/catalogue.ts",
  "src/content/recrutement/vsl-apporteur.ts",
] as const;

describe("documents des apporteurs : un fait, une source", () => {
  it.each(FICHIERS)("%s : aucun montant, délai ni durée en dur", (f) => {
    const t = lire(f);
    expect(t).not.toMatch(/1\s?490/);
    expect(t).not.toMatch(/\b10 jours ouvrés/);
    expect(t).not.toMatch(/sous 7 jours/);
    expect(t).not.toMatch(/remboursons le client sous 30 jours/);
    expect(t).not.toMatch(/2 à 4\s?h/);
    expect(t).not.toMatch(/de 2 à 250/);
    expect(t).not.toMatch(/dirigeants de TPE et PME/);
    expect(t).not.toMatch(/dirigeants de PME\b/);
  });

  it("la trame importe la garantie, sa condition et les délais de remboursement", () => {
    const t = lire("src/features/admin-imprimes/TrameEchangeApporteur.tsx");
    expect(t).toContain("GARANTIE_PHRASE");
    expect(t).toContain("CONDITION_GARANTIE");
    expect(t).toContain("DELAI_DEMANDE_REMBOURSEMENT_JOURS");
    expect(t).toContain("formatTierPrice");
  });

  it("la fiche « rejoindre » ne donne jamais la garantie sans sa condition", () => {
    const t = lire("src/features/apporteurs-reseau/fiches-rejoindre-textes.ts");
    expect(t).toMatch(/GARANTIE_PHRASE\} \$\{CONDITION_GARANTIE\}/);
  });

  it("aucun de ces documents ne parle d'abonnement (les apporteurs n'y touchent pas)", () => {
    for (const f of FICHIERS) {
      if (f.endsWith("TrameEchangeApporteur.tsx")) continue; // texte interne existant, non touché
      expect(lire(f), f).not.toMatch(/abonnement/i);
    }
  });
});
