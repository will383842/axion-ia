import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { REGISTERED_CONTENT_TYPE_NAMES } from "../../generators/registered-types";
import {
  LONGUEUR_TITRE,
  META_TITLE_RULE,
  MARQUE_SUFFIXE,
  MOTS_OUTILS_FIN,
  TYPES_LOCAUX,
  TYPES_TITRE_UNIQUE,
  extraireUniteEntiere,
  partDeQuestions,
  refuserH1Impose,
  verifierH1,
  verifierMetaTitre,
} from "../titre-unique";

const de = (n: number, base = "Gagnez du temps sur vos devis clients") =>
  base.padEnd(n, "x").slice(0, n - 1) + "s";

describe("verifierMetaTitre", () => {
  it("vide", () => expect(verifierMetaTitre("  ")).toEqual(["vide"]));
  it("longueurs 37 / 38 / 45 / 46", () => {
    expect(verifierMetaTitre(de(37))).toContain("longueur");
    expect(verifierMetaTitre(de(38))).toEqual([]);
    expect(verifierMetaTitre(de(45))).toEqual([]);
    expect(verifierMetaTitre(de(46))).toContain("longueur");
  });
  it("fin sur un mot-outil", () => {
    expect(verifierMetaTitre("Automatiser vos devis clients grâce pour")).toContain(
      "fin_mot_outil",
    );
  });
  it("points de suspension", () => {
    expect(verifierMetaTitre("Automatiser vos devis clients et gagner…")).toContain(
      "points_suspension",
    );
    expect(verifierMetaTitre("Automatiser vos devis clients et gagner...")).toContain(
      "points_suspension",
    );
  });
  it("marque", () => {
    expect(verifierMetaTitre("Automatiser vos devis avec Axion-IA aujourd'hui")).toContain(
      "marque",
    );
  });
  it("mot-clé au 4e mot", () => {
    const t = "Gagnez du temps avec la facturation auto";
    // « du », « avec », « la » sont des mots vides : « facturation » est le 3e mot significatif.
    expect(verifierMetaTitre(t, { motCle: "facturation" })).not.toContain("mot_cle_loin");
    expect(verifierMetaTitre(t, { motCle: "auto" })).toContain("mot_cle_loin");
    expect(verifierMetaTitre(t, { motCle: "temps" })).not.toContain("mot_cle_loin");
  });
  it("« IA » vaut « intelligence artificielle » (dans les deux sens)", () => {
    expect(
      verifierMetaTitre("IA et formation : réussir vos équipes", {
        motCle: "intelligence artificielle formation",
      }),
    ).not.toContain("mot_cle_loin");
    expect(
      verifierMetaTitre("Intelligence artificielle : former vos équipes", { motCle: "IA" }),
    ).not.toContain("mot_cle_loin");
  });
  it("élisions et pluriel tolérés", () => {
    expect(
      verifierMetaTitre("Les devis automatisés pour vos équipes", { motCle: "devis" }),
    ).not.toContain("mot_cle_loin");
    expect(
      verifierMetaTitre("L'audit des processus de vos équipes", { motCle: "audits" }),
    ).not.toContain("mot_cle_loin");
    expect(
      verifierMetaTitre("D'abord former vos équipes au quotidien", { motCle: "former" }),
    ).not.toContain("mot_cle_loin");
  });
  it("la règle du prompt liste les mots-outils de MOTS_OUTILS_FIN", () => {
    for (const m of MOTS_OUTILS_FIN) expect(META_TITLE_RULE).toContain(m);
  });
  it("refuserH1Impose : seulement blog_from_title, hors 45-70", () => {
    expect(refuserH1Impose("blog_from_title", "Trop court")).toMatch(/45 à 70/);
    expect(refuserH1Impose("blog_from_title", "x".repeat(71))).toMatch(/71 caractères/);
    expect(refuserH1Impose("blog_from_title", "x".repeat(50))).toBeNull();
    expect(refuserH1Impose("blog_article", "court")).toBeNull();
  });
  it("mots-outils exigés présents", () => {
    for (const m of "de des du la le les pour avec en et ou à au aux sur dans par".split(" ")) {
      expect(MOTS_OUTILS_FIN.has(m)).toBe(true);
    }
  });
});

describe("verifierH1", () => {
  it("bornes 45-70", () => {
    expect(verifierH1(de(44))).toContain("longueur");
    expect(verifierH1(de(45))).toEqual([]);
    expect(verifierH1(de(70))).toEqual([]);
    expect(verifierH1(de(71))).toContain("longueur");
    expect(verifierH1("")).toEqual(["vide"]);
  });
});

describe("extraireUniteEntiere", () => {
  const entier = "Automatiser vos devis clients sans erreur";
  it("texte entier valide", () => expect(extraireUniteEntiere(entier)).toBe(entier));
  it("préfixe exact avant un séparateur", () => {
    const q = `${entier} : le guide complet pour les PME de service`;
    expect(extraireUniteEntiere(q)).toBe(entier);
    expect(q.startsWith(extraireUniteEntiere(q)!)).toBe(true);
  });
  it("jamais de coupe", () => {
    expect(
      extraireUniteEntiere("Automatiser vos devis clients sans erreur ni retard de paiement"),
    ).toBeNull();
    expect(extraireUniteEntiere("court")).toBeNull();
    expect(extraireUniteEntiere(null)).toBeNull();
  });
});

describe("partDeQuestions", () => {
  it("compte les questions", () => {
    expect(partDeQuestions(["A ?", "B", "C", "D ?"])).toBe(0.5);
    expect(partDeQuestions([])).toBe(0);
  });
});

describe("constantes", () => {
  it("21 types, locaux inclus", () => {
    expect(new Set(TYPES_TITRE_UNIQUE)).toEqual(new Set(REGISTERED_CONTENT_TYPE_NAMES));
    expect(TYPES_TITRE_UNIQUE).toHaveLength(21);
    for (const t of TYPES_LOCAUX) expect(TYPES_TITRE_UNIQUE).toContain(t);
    const attendus = REGISTERED_CONTENT_TYPE_NAMES.filter((n) => /ville|local/.test(n));
    expect([...TYPES_LOCAUX].sort()).toEqual([...attendus].sort());
  });
  it("MARQUE_SUFFIXE = seo.ts", () => {
    const src = readFileSync("src/lib/seo.ts", "utf8");
    const m = /TITLE_BRAND_SUFFIX = "([^"]*)"/.exec(src);
    expect(m?.[1]).toBe(MARQUE_SUFFIXE);
  });
  it("longueurs", () => {
    expect(LONGUEUR_TITRE.metaTitle).toEqual({ min: 38, max: 45 });
    expect(LONGUEUR_TITRE.h1).toEqual({ min: 45, max: 70 });
  });
  it("pas de cycle d'import meta-length ↔ titre-unique", async () => {
    const ml = await import("../meta-length");
    const tu = await import("../titre-unique");
    expect(ml.META_TITLE_RULE).toBe(tu.META_TITLE_RULE);
    expect(ml.META_LENGTH.metaTitle).toBe(tu.LONGUEUR_TITRE.metaTitle);
  });
});
