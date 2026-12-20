/**
 * R3 « contenu utile » : plan ET corps des trois générateurs de blog portent la consigne
 * (système ET message utilisateur), sans montant en dur, sans « au moins 3 fois ».
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  CONSIGNE_CONTENU_UTILE_CORPS,
  CONSIGNE_CONTENU_UTILE_PLAN,
} from "../../brand/consigne-contenu-utile";

const DIR = resolve(__dirname, "..");
const GENERATEURS = ["blog-from-keywords.ts", "blog-article.ts", "blog-from-title.ts"] as const;
const src = (f: string) => readFileSync(resolve(DIR, f), "utf8");

describe("consigne contenu utile : le texte", () => {
  for (const [nom, t] of [
    ["plan", CONSIGNE_CONTENU_UTILE_PLAN],
    ["corps", CONSIGNE_CONTENU_UTILE_CORPS],
  ] as const) {
    it(`${nom} : question de dirigeant, un seul H2 pour le mot-clé`, () => {
      expect(t).toMatch(/dirigeant/);
      expect(t).not.toMatch(/patron/i);
      expect(t).toMatch(/UN seul H2/);
      expect(t).toMatch(/combien/i);
    });
  }
  it("corps : tableau, exemple en heures, jeton prix", () => {
    const t = CONSIGNE_CONTENU_UTILE_CORPS;
    expect(t).toMatch(/tableau/i);
    expect(t).toContain("« Exemple »");
    expect(t).toMatch(/HEURES/);
    expect(t).toContain("{{price:journee-ia|flat}}");
  });
  it("plan : prévoit tableau et exemple en heures", () => {
    expect(CONSIGNE_CONTENU_UTILE_PLAN).toMatch(/tableau/i);
    expect(CONSIGNE_CONTENU_UTILE_PLAN).toMatch(/heures/);
  });
  it("aucun montant en dur", () => {
    for (const t of [CONSIGNE_CONTENU_UTILE_PLAN, CONSIGNE_CONTENU_UTILE_CORPS]) {
      expect(t).not.toMatch(/\d\s*(€|EUR\b|euros?)/i);
    }
  });
});

describe.each(GENERATEURS)("%s", (f) => {
  const s = src(f);
  it("« au moins 3 fois » a disparu, remplacé par une règle naturelle", () => {
    expect(s).not.toMatch(/AU MOINS 3 fois/i);
    expect(s).toContain("naturellement, sans répétition forcée");
  });
  it("aucun montant en euros en dur", () => {
    expect(s).not.toMatch(/\d\s*(€|EUR\b|euros?)/i);
  });
  it("le prompt système du plan ET celui du corps portent la consigne", () => {
    expect(s).toMatch(
      /avecConsigneContenuUtile\(\s*applySystemPromptOverride\(\s*SYSTEM_PROMPT_PLAN/,
    );
    expect(s).toMatch(
      /avecConsigneContenuUtile\(\s*applySystemPromptOverride\(\s*SYSTEM_PROMPT_EXPAND/,
    );
  });
  it("le message utilisateur du plan ET celui du corps portent la consigne", () => {
    expect(s).toContain('${consigneContenuUtile("plan")}');
    expect(s).toContain('${consigneContenuUtile("corps")}');
  });
});

describe("la consigne précède le format de sortie attendu (le JSON reste la dernière ligne)", () => {
  it.each([
    ["qa-derived.ts", '${consigneContenuUtile("questions")}', "## Output attendu (JSON)"],
    ["faq-standalone.ts", '${consigneContenuUtile("questions")}', "## Output attendu (JSON)"],
    ["guide-pilier.ts", '${consigneContenuUtile("plan")}', "Rappel : 8-15 sections"],
    ["v7-phase8-shared.ts", "${blocContenuUtile}", "## Output attendu (JSON strict"],
  ])("%s", (f, consigne, sortie) => {
    const s = src(f);
    expect(s.indexOf(consigne)).toBeGreaterThan(-1);
    expect(s.indexOf(consigne)).toBeLessThan(s.indexOf(sortie));
  });
});
