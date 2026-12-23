/**
 * GEO-B (issue #4477, fiches C55, C56, C57, C59, C61) : les anciens générateurs d'articles
 * portent les consignes GEO (H2 en questions, FAQ 5-8, chiffres datés, plan centré lecteur,
 * paragraphes courts). Les prompts ne sont pas exportés : on lit les sources.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  REGLE_CHIFFRES_SOURCES,
  REGLE_DELAIS_GEO,
  REGLE_FAQ_GEO,
  REGLE_PARAGRAPHES_GEO,
  REGLE_PLAN_GEO,
  borneFaq,
  defautsFaq,
} from "../../kb/chiffres-verifies";

const DIR = resolve(__dirname, "..");
const src = (f: string) => readFileSync(resolve(DIR, f), "utf8");
const QUATRE = [
  "blog-from-keywords.ts",
  "blog-from-title.ts",
  "comparison.ts",
  "barometer-insight.ts",
];

describe("consignes GEO des quatre générateurs d'articles", () => {
  for (const f of QUATRE) {
    describe(f, () => {
      const s = src(f);
      it("H2 en questions complètes terminées par ?", () => {
        expect(s).toContain("question complète telle qu'un dirigeant la tape, terminée par ?");
        expect(s).toContain("au moins 60 % des h2 en question");
        expect(s).not.toContain("titre de section, 5-9 mots");
      });
      it("FAQ : 5 à 8 questions de dirigeants, plus de PAA ×8", () => {
        expect(s).toContain("${REGLE_FAQ_GEO}");
        expect(s).toContain("faq:[{q,a}×5 à 8]");
        expect(s).not.toContain("People-Also-Ask");
        expect(s).not.toContain("faq:[{q,a}×8]");
      });
      it("délais : plus de « 0 délai chiffré »", () => {
        expect(s).not.toContain("0 délai chiffré");
        expect(s).toContain("${REGLE_DELAIS_GEO}");
      });
      it("paragraphes courts à la place de « 2-3 paragraphes pleins »", () => {
        expect(s).not.toContain("2-3 paragraphes pleins");
        expect(s).toContain("${REGLE_PARAGRAPHES_GEO}");
      });
      it("plan sans l'ancienne progression centrée Axion-IA", () => {
        expect(s).not.toContain("méthodologie Axion-IA → ROI & preuves");
      });
      it("valide le nombre de questions de la FAQ du plan", () => {
        expect(s).toContain("defautsFaq(candidate.faq)");
        expect(s).toContain("borneFaq(");
      });
    });
  }
  for (const f of ["blog-from-keywords.ts", "blog-from-title.ts"]) {
    it(`${f} : plan réponse → critères → étapes → erreurs → coûts → UNE section Axion-IA.com`, () => {
      expect(src(f)).toContain("${REGLE_PLAN_GEO}");
    });
  }
  it("qa_derived : 5 à 8 questions liées, au moins 5", () => {
    const s = src("qa-derived.ts");
    expect(s).toContain("relatedFaq:[{q,a}×5 à 8]");
    expect(s).toContain("parsed.relatedFaq.length < 5");
    expect(s).not.toContain("0 délai chiffré");
  });
  it("case_study_local : FAQ de 5 au moins", () => {
    const s = src("v7-phase8-generators.ts");
    expect(s).not.toContain("FAQ × 4");
    expect(s).toContain("FAQ × 5 à 8");
    expect(src("v7-phase8-shared.ts")).toContain("FAQ_MIN");
  });
});

describe("règles partagées", () => {
  it("le plan impose l'ordre GEO et une seule section Axion-IA.com", () => {
    expect(REGLE_PLAN_GEO).toMatch(
      /réponse.*critères.*étapes.*erreurs.*coûts et délais sourcés.*UNE seule section « comment Axion-IA\.com/s,
    );
    expect(REGLE_PLAN_GEO).not.toContain("progression logique");
  });
  it("FAQ : 5 à 8, phrase entière, 2 variantes longues, 40 à 60 mots", () => {
    expect(REGLE_FAQ_GEO).toContain("5 à 8");
    expect(REGLE_FAQ_GEO).toContain("2 variantes longues");
    expect(REGLE_FAQ_GEO).toContain("40 à 60 mots");
  });
  it("chiffre = valeur + année + source nommée + lien", () => {
    expect(REGLE_CHIFFRES_SOURCES).toContain(
      "valeur + année + source nommée + lien, dans la même phrase",
    );
  });
  it("délai : aucun promis par Axion-IA.com, source publique permise", () => {
    expect(REGLE_DELAIS_GEO).toContain("aucun délai promis par Axion-IA.com");
    expect(REGLE_DELAIS_GEO).toContain("source publique");
  });
  it("paragraphes : 2 à 4 phrases, 70 mots au plus", () => {
    expect(REGLE_PARAGRAPHES_GEO).toContain("70 mots au plus");
  });
});

describe("schéma de sortie : FAQ de 5 à 8", () => {
  const faq = (n: number) => Array.from({ length: n }, (_, i) => ({ q: `Q${i}`, a: "r" }));
  it("refuse 4 et 9 questions", () => {
    expect(defautsFaq(faq(4))).toHaveLength(1);
    expect(defautsFaq(faq(9))).toHaveLength(1);
    expect(defautsFaq(undefined)).toHaveLength(1);
  });
  it("accepte 5, 6, 7 et 8", () => {
    for (const n of [5, 6, 7, 8]) expect(defautsFaq(faq(n))).toEqual([]);
  });
  it("borneFaq rogne à 8 sans rien inventer", () => {
    expect(borneFaq(faq(9))).toHaveLength(8);
    expect(borneFaq(faq(4))).toHaveLength(4);
  });
});
