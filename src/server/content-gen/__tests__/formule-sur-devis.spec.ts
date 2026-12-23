// AUD-L37 : une seule formule « sur devis », celle du Guide de conviction.
import { describe, expect, it } from "vitest";
import { CONSIGNE_PRIX, FORMULE_SUR_DEVIS } from "@/server/content-gen/brand/consigne-prix";
import {
  CONSIGNE_CONVICTION,
  CONSIGNE_CONVICTION_COURTE,
} from "@/server/content-gen/brand/guide-conviction";

/** Formules citées « sur devis… » par le guide, telles qu'il les écrit après « prix : ». */
const formulesDuGuide = (texte: string): string[] =>
  [...texte.matchAll(/(?:prix|IA approfondi) : « (sur devis[^»]*) »[.,]/g)]
    .map((m) => m[1]!.trim())
    // « Pour tout autre prix : « sur devis » » (faits à insérer) est la forme abrégée.
    .filter((f) => f !== "sur devis");

describe("formule « sur devis »", () => {
  it.each([
    ["consigne complète", CONSIGNE_CONVICTION],
    ["consigne courte", CONSIGNE_CONVICTION_COURTE],
  ])("la %s du guide écrit la même formule que consigne-prix", (_nom, texte) => {
    const formules = formulesDuGuide(texte);
    expect(formules.length).toBeGreaterThan(0);
    for (const f of formules) expect(f).toBe(FORMULE_SUR_DEVIS);
  });

  it("la consigne de prix emploie cette formule", () => {
    expect(CONSIGNE_PRIX).toContain(`« ${FORMULE_SUR_DEVIS} »`);
  });
});
