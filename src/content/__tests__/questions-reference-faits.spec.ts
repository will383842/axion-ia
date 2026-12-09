import { describe, it, expect } from "vitest";
import { QUESTIONS_REFERENCE, faqItems } from "../questions-reference";
import { CONDITION_GARANTIE, GARANTIE_PHRASE } from "../journee-ia-commun";
import {
  DELAI_AU_DEVIS_FR,
  DEROULE_PUBLIC_JOURNEE_IA_FR,
  ZONE_INTERVENTION_FR,
} from "../faits-reference";

const toutes = faqItems(Object.keys(QUESTIONS_REFERENCE));
const reponse = (id: string) => faqItems([id])[0]!.answer;

describe("questions-reference : faits du plan de corrections", () => {
  it("aucune réponse ne contient 4 470, « 2 à 4 h », « 7 jours » ni « métropolitaine »", () => {
    for (const q of toutes) {
      expect(q.answer, q.id).not.toMatch(/4[\s  ]?470/);
      expect(q.answer, q.id).not.toMatch(/2 à 4 ?h/);
      expect(q.answer, q.id).not.toMatch(/7 jours/);
      expect(q.answer, q.id).not.toMatch(/métropolitaine/i);
    }
  });

  it("ref-journee-prix porte la garantie sans montant, sa condition et le déroulé public", () => {
    const r = reponse("ref-journee-prix");
    expect(r).toContain(GARANTIE_PHRASE);
    expect(r).toContain(CONDITION_GARANTIE);
    expect(r).toContain(DEROULE_PUBLIC_JOURNEE_IA_FR);
  });

  it("le coaching renvoie le délai au devis et la zone vient de la source unique", () => {
    expect(reponse("ref-coaching")).toContain(DELAI_AU_DEVIS_FR);
    expect(reponse("ref-coaching")).toContain(ZONE_INTERVENTION_FR);
    expect(reponse("ref-partout-france")).toContain(ZONE_INTERVENTION_FR);
  });
});
