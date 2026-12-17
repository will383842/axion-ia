import { describe, expect, it } from "vitest";
import { couperAuMot, couperMetaDescription, preparerMetas } from "../metas-publication";
import { META_LENGTH } from "../../shared/meta-length";

const vide = {
  titres: new Set<string>(),
  metaTitres: new Set<string>(),
  metaDescriptions: new Set<string>(),
};
const e = {
  title: "Marge et trésorerie en PME",
  metaTitle: "Marge PME",
  metaDescription: "ok",
  directAnswer: null,
};

describe("préparation des métas", () => {
  it("coupe à la limite de mot", () => {
    expect(couperAuMot("alpha beta gamma", 12)).toBe("alpha beta");
    expect(couperAuMot("alpha beta", 10)).toBe("alpha beta");
  });
  it("remplace le metaTitle sans mot-clé par le titre qui l'a", () => {
    const r = preparerMetas({ ...e, motCle: "trésorerie" }, vide);
    expect(r.metaTitle).toBe(e.title);
    expect(r.corrections.join()).toContain("mot-clé");
  });
  it("ne touche pas au metaTitle déjà bon, ni sans mot-clé", () => {
    expect(
      preparerMetas({ ...e, metaTitle: "Trésorerie PME", motCle: "trésorerie" }, vide).metaTitle,
    ).toBe("Trésorerie PME");
    expect(preparerMetas(e, vide).metaTitle).toBe("Marge PME");
  });
  it("mot-clé absent aussi du titre : rapporté, rien d'inventé", () => {
    const r = preparerMetas({ ...e, motCle: "assurance" }, vide);
    expect(r.metaTitle).toBe("Marge PME");
    expect(r.restes.join()).toContain("assurance");
  });
  it("méta-description déjà prise : repli sur la réponse directe si libre", () => {
    const rep =
      "Une réponse directe assez longue pour servir de description, sans copier aucun autre article du site, et qui tient la fourchette.";
    const prises = { ...vide, metaDescriptions: new Set(["ok"]) };
    const r = preparerMetas({ ...e, directAnswer: rep }, prises);
    expect(r.metaDescription.length).toBeLessThanOrEqual(160);
    expect(r.metaDescription).toContain("réponse directe");
  });
  it("repli de méta sous 120 caractères refusé (le contrôle bloquant le retiendrait)", () => {
    const rep =
      "Une réponse directe trop courte pour une méta, mais de plus de soixante-dix caractères.";
    const prises = { ...vide, metaDescriptions: new Set(["ok"]) };
    const r = preparerMetas({ ...e, metaDescription: "ok", directAnswer: rep }, prises);
    expect(r.metaDescription).toBe("ok");
    expect(r.restes.join()).toContain("metaDescription déjà portée");
  });
  it("sans repli sûr ou titre déjà pris : rapporté seulement", () => {
    const r = preparerMetas(e, {
      titres: new Set(["marge et tresorerie en pme"]),
      metaTitres: new Set(["marge pme"]),
      metaDescriptions: new Set(["ok"]),
    });
    expect(r.title).toBe(e.title);
    expect(r.metaTitle).toBe(e.title); // repli libre sur le titre
    expect(r.restes).toHaveLength(2); // titre et méta-description rapportés, non réécrits
  });

  it("titre repris en metaTitle : borné à 49 comme la porte B11, ville gardée", () => {
    const title = "Automatiser la gestion des devis et des factures pour les artisans à Lyon";
    const r = preparerMetas(
      { title, metaTitle: "Facturation simple : le guide", metaDescription: "ok", motCle: "devis" },
      vide,
    );
    expect(r.metaTitle.length).toBeLessThanOrEqual(META_LENGTH.metaTitle.max);
    expect(r.metaTitle).toMatch(/Lyon$/);
    expect(r.metaTitle).toContain("devis");
  });
  it("mot-clé perdu par la coupe à 49 : rapporté, metaTitle d'origine gardé", () => {
    const title = "Automatiser la gestion des devis et des factures pour les artisans à Lyon";
    const r = preparerMetas(
      {
        title,
        metaTitle: "Gestion des devis : le guide",
        metaDescription: "ok",
        motCle: "artisans",
      },
      vide,
    );
    expect(r.metaTitle).toBe("Gestion des devis : le guide");
    expect(r.restes.join()).toContain("artisans");
  });
  it("méta trop longue : coupée en fin de phrase quand une phrase tient", () => {
    const meta =
      "Les artisans de Lyon gagnent du temps sur leurs devis grâce à l'IA, avec des outils simples et des exemples concrets. Une seconde phrase beaucoup trop longue pour tenir.";
    const coupe = couperMetaDescription(meta);
    expect(coupe.length).toBeLessThanOrEqual(160);
    expect(coupe.endsWith(".")).toBe(true);
  });
});
