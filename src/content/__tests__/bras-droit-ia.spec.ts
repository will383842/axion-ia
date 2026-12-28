import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BRAS_DROIT_IA,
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
];

describe("Bras droit IA : source unique", () => {
  it("aucun texte ne déclenche un interdit", () => {
    for (const t of TEXTES) {
      for (const re of INTERDITS_BRAS_DROIT_IA) {
        expect(re.test(t), `${re} dans « ${t} »`).toBe(false);
      }
    }
  });

  it("jamais gratuit, payant, offert ni sans frais ; mis à disposition dès la fin de votre Journée IA", () => {
    const touche = (t: string) => INTERDITS_BRAS_DROIT_IA.some((re) => re.test(t));
    for (const mot of ["gratuit", "payant", "offert", "sans frais"])
      expect(touche(`un accès ${mot}`)).toBe(true);
    for (const t of [BRAS_DROIT_IA.ligne, BRAS_DROIT_IA.paragraphe, BRAS_DROIT_IA.faq.reponse]) {
      expect(t).toContain("mis à votre disposition dès la fin de votre Journée IA");
      expect(t).not.toMatch(/dès que vous (?:êtes|devenez) client/i);
    }
  });

  it("28/12 : les pages qui recopient la formule ne reviennent pas à « dès que vous êtes client »", () => {
    for (const f of [
      "src/app/[locale]/journee-ia/contenu.ts",
      "src/app/[locale]/journee-ia/_v2027/contenu-2027.ts",
      "src/app/[locale]/pour/[public]/_v2027/contenu-2027.ts",
      "src/app/[locale]/pour/[public]/_v2027/CorpsPour.tsx",
      "src/components/equipe/ServicesEtDirection.tsx",
    ]) {
      const texte = readFileSync(f, "utf8");
      expect(texte, f).toMatch(/dès\s+la\s+fin\s+de\s+(?:votre|la)\s+Journée\s+IA/i);
      expect(texte, f).not.toMatch(/dès\s+que\s+vous\s+(?:êtes|devenez)\s+clients?/i);
    }
  });

  it("la réponse de la FAQ fait 40 à 81 mots (texte du plan mot pour mot : 81)", () => {
    const mots = BRAS_DROIT_IA.faq.reponse.trim().split(/\s+/).length;
    expect(mots).toBeGreaterThanOrEqual(40);
    expect(mots).toBeLessThanOrEqual(81);
  });

  it("les interdits attrapent « lancé » et « disponible dès », pas un texte neutre", () => {
    const touche = (t: string) => INTERDITS_BRAS_DROIT_IA.some((re) => re.test(t));
    expect(touche("Il est lancé")).toBe(true);
    expect(touche("disponible dès demain")).toBe(true);
    expect(touche("des heures gagnées chaque semaine")).toBe(false);
  });

  it("garde 16/12 : aucune fonction précise n'est prêtée au Bras droit IA", () => {
    const touche = (t: string) => INTERDITS_BRAS_DROIT_IA.some((re) => re.test(t));
    for (const fonction of [
      "il rédige vos devis",
      "des relances clients",
      "un compte rendu de réunion",
      "les comptes rendus",
      "vos courriers",
      "des synthèses",
      "un tableau poste par poste",
    ])
      expect(touche(fonction), fonction).toBe(true);
    const publics = [
      BRAS_DROIT_IA.ligne,
      BRAS_DROIT_IA.paragraphe,
      ...BRAS_DROIT_IA.benefices,
      BRAS_DROIT_IA.faq.reponse,
    ].join(" ");
    expect(publics).not.toMatch(/devis|relance|compte[s]? rendu|courrier|synth[eè]se|consignes/i);
  });

  it("garde 16/12 : l'outil est présenté comme évolutif, sans liste de fonctions", () => {
    expect(BRAS_DROIT_IA.benefices.join(" ")).toMatch(
      /s'enrichit de nouveaux outils au fil du temps/,
    );
    expect(Object.keys(BRAS_DROIT_IA)).toEqual(["ligne", "paragraphe", "benefices", "faq"]);
  });

  it("L14 : un but, jamais un résultat acquis", () => {
    const publics = [
      BRAS_DROIT_IA.ligne,
      BRAS_DROIT_IA.paragraphe,
      ...BRAS_DROIT_IA.benefices,
      BRAS_DROIT_IA.faq.reponse,
    ].join(" ");
    expect(publics).not.toMatch(/il vous fait gagner|heures gagnées/i);
    expect(BRAS_DROIT_IA.ligne).toContain("pour vous faire gagner des heures chaque semaine");
  });
});
