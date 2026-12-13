import { describe, expect, it } from "vitest";
import {
  BRAS_DROIT_IA,
  EXEMPLES_METIERS_BRAS_DROIT_IA,
  EXEMPLES_ORGANISATIONS_BRAS_DROIT_IA,
  INTERDITS_BRAS_DROIT_IA,
  NOM_BRAS_DROIT_IA,
  NOM_COMPLET_BRAS_DROIT_IA,
} from "@/content/bras-droit-ia";

const TEXTES = [
  NOM_BRAS_DROIT_IA,
  NOM_COMPLET_BRAS_DROIT_IA,
  BRAS_DROIT_IA.ligne,
  BRAS_DROIT_IA.paragraphe,
  BRAS_DROIT_IA.limite,
  ...BRAS_DROIT_IA.benefices,
  BRAS_DROIT_IA.faq.question,
  BRAS_DROIT_IA.faq.reponse,
  ...EXEMPLES_METIERS_BRAS_DROIT_IA.flatMap((m) => [m.metier, ...m.exemples]),
  ...EXEMPLES_ORGANISATIONS_BRAS_DROIT_IA.flatMap((o) => [o.organisation, ...o.exemples]),
];

describe("Bras droit IA : source unique", () => {
  it("aucun texte ne déclenche un interdit", () => {
    for (const t of TEXTES) {
      for (const re of INTERDITS_BRAS_DROIT_IA) {
        expect(re.test(t), `${re} dans « ${t} »`).toBe(false);
      }
    }
  });

  it("tout « gratuit » est accolé à ses bénéficiaires", () => {
    for (const t of TEXTES) {
      expect(
        /(?<!Avec la Journée IA, l'accès )gratuit(?![^.]{0,40}(?:client|pour eux|compris avec))/i.test(
          t,
        ),
        t,
      ).toBe(false);
    }
  });

  it("la réponse de la FAQ fait environ 40 à 80 mots (81 dans le texte du plan)", () => {
    const mots = BRAS_DROIT_IA.faq.reponse.trim().split(/\s+/).length;
    expect(mots).toBeGreaterThanOrEqual(40);
    expect(mots).toBeLessThanOrEqual(85);
  });

  it("la limite parle du micro-forfait et de l'accord écrit", () => {
    expect(BRAS_DROIT_IA.limite).toContain("micro-forfait");
    expect(BRAS_DROIT_IA.limite).toContain("accord écrit");
  });
});
