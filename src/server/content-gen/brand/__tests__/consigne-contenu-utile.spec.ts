import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  avecConsigneContenuUtile,
  CONSIGNE_CONTENU_UTILE_CORPS,
  CONSIGNE_CONTENU_UTILE_PLAN,
  EXCEPTION_EXEMPLE_HEURES,
  MARQUEUR_CONTENU_UTILE,
} from "../consigne-contenu-utile";
import { passesPriceGate } from "../../quality/price-gate";
import { retirerPhrasesChiffreesSansSource } from "../../quality/faits-avant-publication";

const occurrences = (t: string, m: string) => t.split(m).length - 1;

describe("avecConsigneContenuUtile", () => {
  for (const portee of ["plan", "corps"] as const) {
    it(`${portee} : appelée deux fois, la consigne n'est ajoutée qu'une fois`, () => {
      const une = avecConsigneContenuUtile("Prompt de base", portee);
      const deux = avecConsigneContenuUtile(une, portee);
      expect(deux).toBe(une);
      expect(occurrences(deux, MARQUEUR_CONTENU_UTILE)).toBe(1);
    });
  }
});

describe("exemple « heures » : ni price-gate ni contrôle des chiffres ne le rejettent", () => {
  const exemple =
    "Exemple : 5 h par semaine passées à relancer les devis, 2 h après automatisation.";
  it("price-gate", () => {
    expect(passesPriceGate(exemple)).toBe(true);
  });
  it("retrait des phrases chiffrées sans source : l'exemple reste", () => {
    const r = retirerPhrasesChiffreesSansSource(`<p>${exemple}</p>`);
    expect(r.retirees).toEqual([]);
    expect(r.bodyHtml).toContain("5 h par semaine");
  });
});

describe("exception de l'Exemple en heures", () => {
  it("présente l'exemple comme une hypothèse, pas un résultat client", () => {
    expect(EXCEPTION_EXEMPLE_HEURES).toMatch(/hypothèse/);
    expect(EXCEPTION_EXEMPLE_HEURES).toMatch(/jamais comme un résultat client/);
  });
  it("les blocs plan et corps la portent", () => {
    expect(CONSIGNE_CONTENU_UTILE_PLAN).toContain(EXCEPTION_EXEMPLE_HEURES);
    expect(CONSIGNE_CONTENU_UTILE_CORPS).toContain(EXCEPTION_EXEMPLE_HEURES);
  });
  it("tableau : <thead>, 3 lignes, pas de <caption>", () => {
    for (const t of [CONSIGNE_CONTENU_UTILE_PLAN, CONSIGNE_CONTENU_UTILE_CORPS]) {
      expect(t).toMatch(/OBLIGATOIRE/);
      expect(t).toMatch(/<thead>/);
      expect(t).toMatch(/3 lignes/);
    }
    expect(CONSIGNE_CONTENU_UTILE_CORPS).toMatch(/Pas de <caption>/);
  });
  const GEN = ["blog-article.ts", "blog-from-keywords.ts", "blog-from-title.ts"];
  for (const f of GEN) {
    it(`${f} : chaque prompt (plan, corps) porte l'exception`, () => {
      const s = readFileSync(resolve(__dirname, "../../generators", f), "utf8");
      const plan = s.slice(
        s.indexOf("const SYSTEM_PROMPT_PLAN"),
        s.indexOf("const SYSTEM_PROMPT_EXPAND"),
      );
      const corps = s.slice(s.indexOf("const SYSTEM_PROMPT_EXPAND"), s.indexOf("export const"));
      expect(occurrences(plan, "${EXCEPTION_EXEMPLE_HEURES}")).toBeGreaterThanOrEqual(2);
      expect(occurrences(corps, "${EXCEPTION_EXEMPLE_HEURES}")).toBeGreaterThanOrEqual(4);
      expect(s).toContain('${consigneContenuUtile("plan")}');
      expect(s).toContain('${consigneContenuUtile("corps")}');
    });
  }
});
