/**
 * F127 : pour CHAQUE générateur enregistré, la consigne « contenu utile » est soit attendue
 * (avec sa portée), soit exclue AVEC sa raison. Un nouveau type oublié fait rougir ce test :
 * il faut le classer ici.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { REGISTERED_CONTENT_TYPE_NAMES } from "../../generators/registered-types";
import { CONFIGS_PHASE8_POUR_TEST } from "../../generators/v7-phase8-generators";
import {
  MARQUEUR_CONTENU_UTILE,
  avecConsigneContenuUtile,
  consigneContenuUtile,
} from "../consigne-contenu-utile";

type Verdict =
  | { attendue: "plan+corps" | "plan+section" | "questions"; fichier: string }
  | { attendue: "corps" | "questions"; v7: true }
  | { attendue: false; raison: string };

const GEN = resolve(__dirname, "../../generators");
const lire = (f: string) => readFileSync(resolve(GEN, f), "utf8");

export const REGISTRE: Record<string, Verdict> = {
  blog_article: { attendue: "plan+corps", fichier: "blog-article.ts" },
  blog_from_keywords: { attendue: "plan+corps", fichier: "blog-from-keywords.ts" },
  blog_from_title: { attendue: "plan+corps", fichier: "blog-from-title.ts" },
  guide_pilier: { attendue: "plan+section", fichier: "guide-pilier.ts" },
  qa_derived: { attendue: "questions", fichier: "qa-derived.ts" },
  faq_standalone: { attendue: "questions", fichier: "faq-standalone.ts" },
  long_tail_keyword: { attendue: "corps", v7: true },
  pain_point_solution: { attendue: "corps", v7: true },
  how_to_x_in_y: { attendue: "corps", v7: true },
  what_is_x: { attendue: "corps", v7: true },
  faq_geo: { attendue: "questions", v7: true },
  blog_from_rss: {
    attendue: false,
    raison: "a déjà ses propres règles (sources RSS, chiffres du flux)",
  },
  comparison: {
    attendue: false,
    raison: "interdit volontairement les prix en dur : la règle du prix y serait contradictoire",
  },
  barometer_insight: {
    attendue: false,
    raison: "article ancré sur les chiffres du baromètre : un calcul en heures y serait inventé",
  },
  vs_comparator: {
    attendue: false,
    raison: "son prompt impose déjà son propre tableau comparatif et un verdict sans marque",
  },
  alternative_to: {
    attendue: false,
    raison: "son prompt impose déjà son propre tableau comparatif par catégorie",
  },
  top_x_in_y: {
    attendue: false,
    raison: "son prompt impose déjà un classement de 10 éléments et son tableau récapitulatif",
  },
  best_for_x_in_y: {
    attendue: false,
    raison: "compare des options (critères, prix) : la règle du prix serait contradictoire",
  },
  calculator_roi: {
    attendue: false,
    raison: "porte sa propre méthode de calcul de ROI et son tableau de scénarios",
  },
  glossary_term: {
    attendue: false,
    raison: "définition courte (300-500 mots) : ni tableau ni calcul ne s'y prêtent",
  },
  case_study_local: {
    attendue: false,
    raison: "interdit tout chiffre sans source citée : l'exemple en heures serait contradictoire",
  },
};

describe("consigne contenu utile : registre par type", () => {
  it("chaque type enregistré est classé (attendu ou exclu avec raison)", () => {
    const manquants = REGISTERED_CONTENT_TYPE_NAMES.filter((t) => !(t in REGISTRE));
    expect(manquants, `type(s) non classé(s) : ${manquants.join(", ")}`).toEqual([]);
    const inconnus = Object.keys(REGISTRE).filter(
      (t) => !(REGISTERED_CONTENT_TYPE_NAMES as readonly string[]).includes(t),
    );
    expect(inconnus).toEqual([]);
  });

  it("chaque exclusion porte une raison écrite", () => {
    for (const [type, v] of Object.entries(REGISTRE)) {
      if (v.attendue === false) expect(v.raison.length, type).toBeGreaterThan(20);
    }
  });

  for (const [type, v] of Object.entries(REGISTRE)) {
    if (v.attendue === false) {
      it(`${type} : exclu, aucune consigne branchée`, () => {
        const f = type.replace(/_/g, "-") + ".ts";
        const fichiers: string[] = [];
        try {
          fichiers.push(lire(f));
        } catch {
          /* type v7 : config dans v7-phase8-generators.ts */
        }
        const cfg = CONFIGS_PHASE8_POUR_TEST[type];
        if (cfg) expect(cfg.consigneContenuUtile, type).toBeUndefined();
        for (const src of fichiers) expect(src).not.toMatch(/consigne-contenu-utile/);
      });
    } else if ("v7" in v) {
      it(`${type} : config v7 en « ${v.attendue} »`, () => {
        expect(CONFIGS_PHASE8_POUR_TEST[type]?.consigneContenuUtile).toBe(v.attendue);
      });
    } else {
      it(`${type} : consigne « ${v.attendue} » branchée dans ${v.fichier}`, () => {
        const s = lire(v.fichier);
        expect(s).toContain("consigne-contenu-utile");
        if (v.attendue === "plan+corps") {
          expect(s).toContain('${consigneContenuUtile("plan")}');
          expect(s).toContain('${consigneContenuUtile("corps")}');
        } else if (v.attendue === "plan+section") {
          expect(s).toContain('${consigneContenuUtile("plan")}');
          expect(s).toContain('${consigneContenuUtile("section")}');
          expect(s).toMatch(/avecConsigneContenuUtile\([\s\S]{0,200}"plan"/);
          expect(s).toMatch(/avecConsigneContenuUtile\(SYSTEM_PROMPT_SECTION, "section"\)/);
        } else {
          expect(s).toContain('${consigneContenuUtile("questions")}');
          expect(s).toMatch(/avecConsigneContenuUtile\([\s\S]{0,200}"questions"/);
        }
      });
    }
  }
});

describe("consigne contenu utile : portées", () => {
  it("idempotente, une seule fois par prompt, toutes portées", () => {
    for (const p of ["plan", "corps", "questions", "section"] as const) {
      const une = avecConsigneContenuUtile("base", p);
      expect(avecConsigneContenuUtile(une, p)).toBe(une);
      expect(une.split(MARQUEUR_CONTENU_UTILE).length - 1).toBe(1);
    }
  });
  it("format court : pas de tableau obligatoire, questions réelles de dirigeants, jeton prix", () => {
    const t = consigneContenuUtile("questions");
    expect(t).toMatch(/vraies questions de dirigeant/);
    expect(t).not.toMatch(/OBLIGATOIRE\s*:/);
    expect(t).toContain("{{price:journee-ia|flat}}");
  });
  it("aucune portée ne contient de montant en dur ni de mot interdit", () => {
    for (const p of ["plan", "corps", "questions", "section"] as const) {
      const t = consigneContenuUtile(p);
      expect(t).not.toMatch(/\d\s*(€|EUR\b|euros?)/i);
      expect(t).not.toMatch(/garanti|certifié|leader/i);
    }
  });
  it("la chaîne (rédacteur sous contrat de faits) n'en reçoit pas : aucun chiffre hors dossier", () => {
    const s = readFileSync(resolve(__dirname, "../../chaine/roles/redacteur.ts"), "utf8");
    expect(s).not.toMatch(/consigne-contenu-utile/);
    expect(s).toMatch(/aucun chiffre hors du dossier de preuves/);
  });
});
