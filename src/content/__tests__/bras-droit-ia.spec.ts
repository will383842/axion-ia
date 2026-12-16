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

  it("jamais gratuit, payant, offert ni sans frais ; mis à disposition dès que vous êtes client", () => {
    const touche = (t: string) => INTERDITS_BRAS_DROIT_IA.some((re) => re.test(t));
    for (const mot of ["gratuit", "payant", "offert", "sans frais"])
      expect(touche(`un accès ${mot}`)).toBe(true);
    for (const t of [BRAS_DROIT_IA.ligne, BRAS_DROIT_IA.paragraphe, BRAS_DROIT_IA.faq.reponse])
      expect(t).toContain("mis à votre disposition dès que vous êtes client");
  });

  it("la réponse de la FAQ fait 40 à 81 mots (texte du plan mot pour mot : 81)", () => {
    const mots = BRAS_DROIT_IA.faq.reponse.trim().split(/\s+/).length;
    expect(mots).toBeGreaterThanOrEqual(40);
    expect(mots).toBeLessThanOrEqual(81);
  });

  it("les interdits attrapent « lancé » mais pas « relances »", () => {
    const touche = (t: string) => INTERDITS_BRAS_DROIT_IA.some((re) => re.test(t));
    expect(touche("Il est lancé")).toBe(true);
    expect(touche("disponible dès demain")).toBe(true);
    expect(touche("des relances clients")).toBe(false);
  });
});
