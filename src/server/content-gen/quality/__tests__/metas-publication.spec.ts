import { describe, expect, it } from "vitest";
import {
  candidatsMetas,
  couperAuMot,
  metaTitreDepuisTitre,
  preparerMetas,
} from "../metas-publication";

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
      "Une réponse directe assez longue pour servir de description, sans copier aucun autre article du site.";
    const prises = { ...vide, metaDescriptions: new Set(["ok"]) };
    const r = preparerMetas({ ...e, directAnswer: rep }, prises);
    expect(r.metaDescription.length).toBeLessThanOrEqual(160);
    expect(r.metaDescription).toContain("réponse directe");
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
});

describe("métas tirées du titre : longueur, ville, formules (relecture 16/12)", () => {
  const titreVille =
    "IA générative pour les cabinets d'expertise comptable : le guide pratique à Clermont-Ferrand";
  it("ne remplace pas un metaTitle par un titre coupé qui perd la ville", () => {
    const r = preparerMetas(
      {
        title: titreVille,
        metaTitle: "Le guide pratique à Clermont-Ferrand",
        metaDescription: "x",
        motCle: "expertise comptable",
      },
      vide,
    );
    expect(r.metaTitle).toBe("Le guide pratique à Clermont-Ferrand");
    expect(r.restes.join()).toContain("expertise comptable");
  });
  it("un metaTitle tiré du titre tient dans 49 caractères", () => {
    expect(metaTitreDepuisTitre("Trésorerie des PME : marge, résultat et bilan")).toBe(
      "Trésorerie des PME : marge, résultat et bilan",
    );
    const r = metaTitreDepuisTitre(
      "Trésorerie des PME : marge, résultat, bilan et masse salariale expliqués",
    );
    expect(r === null || r.length <= 49).toBe(true);
  });
  it("repli de méta-description refusé si la réponse directe porte une formule refusée", () => {
    const rep =
      "Les patrons de PME récupèrent du temps perdu chaque semaine grâce à une IA bien réglée sur leurs dossiers.";
    const r = preparerMetas(
      { ...e, directAnswer: rep },
      { ...vide, metaDescriptions: new Set(["ok"]) },
    );
    expect(r.metaDescription).toBe("ok");
    expect(r.restes.join()).toContain("metaDescription");
  });
  it("les candidats cherchés en base couvrent les valeurs écrites", () => {
    const c = candidatsMetas({ ...e, metaDescription: "m ".repeat(100) });
    expect(c.metaTitres).toContain("Marge PME");
    expect(c.metaTitres).toContain(e.title);
    expect(c.metaDescriptions.some((d) => d.length <= 160)).toBe(true);
  });
});
