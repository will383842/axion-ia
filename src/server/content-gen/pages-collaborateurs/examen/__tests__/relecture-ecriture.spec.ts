import { describe, expect, it } from "vitest";
import {
  CODES_ECRITURE,
  CONSIGNE_ECRITURE,
  MODELE_RELECTURE_ECRITURE,
  blocPourArbitre,
  lireReponseEcriture,
  schemaEcriture,
} from "../relecture-ecriture";
import { MODELE_REDACTION } from "../../consigne";

describe("relecture d'écriture (2e modèle)", () => {
  it("utilise un autre modèle que celui qui écrit", () => {
    expect(MODELE_RELECTURE_ECRITURE).not.toBe(MODELE_REDACTION);
  });
  it("la consigne nomme le vocabulaire interdit et laisse la décision à l'humain", () => {
    expect(CONSIGNE_ECRITURE).toContain("indépendant");
    expect(CONSIGNE_ECRITURE).toContain("apporteur d'affaires");
    expect(CONSIGNE_ECRITURE).toContain("point d'exclamation");
    expect(CONSIGNE_ECRITURE).toContain("le dirigeant décide");
  });
  it("le schéma est fermé sur les codes connus", () => {
    const s = schemaEcriture() as { properties: { codes: { items: { enum: string[] } } } };
    expect(s.properties.codes.items.enum).toEqual([...CODES_ECRITURE]);
  });
  it("lit un verdict valide et écarte les codes inconnus", () => {
    const r = lireReponseEcriture(
      JSON.stringify({
        style: 4,
        naturel: 3,
        codes: ["ecr_formule_creuse", "ecr_formule_creuse", "bidon"],
        precision: "Deux formules creuses.",
      }),
    );
    expect(r).toEqual({
      ok: true,
      verdict: {
        style: 4,
        naturel: 3,
        codes: ["ecr_formule_creuse"],
        precision: "Deux formules creuses.",
      },
      codesInconnus: 1,
    });
  });
  it("refuse une note hors bornes ou une réponse illisible", () => {
    expect(lireReponseEcriture(JSON.stringify({ style: 9, naturel: 3, codes: [] })).ok).toBe(false);
    expect(lireReponseEcriture("pas du json").ok).toBe(false);
  });
  it("vide une précision qui recopie la page", () => {
    const page = Array.from({ length: 20 }, (_, i) => `mot${i}`).join(" ");
    const r = lireReponseEcriture(
      JSON.stringify({ style: 3, naturel: 3, codes: [], precision: page }),
      [page],
    );
    expect(r.ok && r.verdict.precision).toBe("");
  });
  it("le bloc de l'arbitre est un avis, pas une décision", () => {
    const b = blocPourArbitre({
      style: 2,
      naturel: 3,
      codes: ["ecr_vocabulaire"],
      precision: "<x>",
    });
    expect(b).toContain("ecr_vocabulaire");
    expect(b).toContain("ne te lie pas");
    expect(b).not.toContain("<x>");
  });
});

describe("consigne d'écriture v2 (lot 10)", () => {
  it("est figée en v2 et cite les nouveaux interdits et la charte", async () => {
    const m = await import("../relecture-ecriture");
    expect(m.VERSION_CONSIGNE_ECRITURE).toBe("pc-relecture-ecriture-v2");
    for (const t of [
      "depuis 2023",
      "Aucun gain garanti",
      "Axion-IA.com",
      "CHARTE-AXION-IA-COM",
      "Grenoble",
    ]) {
      expect(m.CONSIGNE_ECRITURE).toContain(t);
    }
  });
});
