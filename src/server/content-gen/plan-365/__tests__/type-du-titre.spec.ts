import { describe, expect, it } from "vitest";
import {
  consigneFormeCorps,
  consigneFormePlan,
  GABARIT_PAR_MODELE,
  MODELES_TITRE,
  modeleDuPayload,
} from "../type-du-titre";

const payload = (plan365: Record<string, unknown>) => ({ plan365 });

describe("modeleDuPayload", () => {
  it("sans repère → null", () => {
    expect(modeleDuPayload(payload({ modele: "faq" }))).toBeNull();
    expect(modeleDuPayload(payload({ modele: "faq", typeDuTitre: 0 }))).toBeNull();
    expect(modeleDuPayload({})).toBeNull();
    expect(modeleDuPayload(null)).toBeNull();
    expect(modeleDuPayload("x")).toBeNull();
  });
  it("modèle inconnu → null", () => {
    expect(modeleDuPayload(payload({ modele: "poeme", typeDuTitre: 1 }))).toBeNull();
    expect(modeleDuPayload(payload({ typeDuTitre: 1 }))).toBeNull();
  });
  it("les 9 modèles", () => {
    const attendu = {
      guide: "guide",
      "guide-pilier": "guide",
      analyse: "analyse",
      comparatif: "comparatif",
      faq: "faq",
      definition: "definition",
      chiffres: "chiffres",
      selection: "selection",
      actualite: "analyse",
    };
    expect(MODELES_TITRE).toHaveLength(9);
    for (const m of MODELES_TITRE) {
      expect(modeleDuPayload(payload({ modele: m, typeDuTitre: 1 }))).toBe(m);
      expect(GABARIT_PAR_MODELE[m]).toBe(attendu[m]);
    }
  });
});

describe("consignes de forme", () => {
  it.each(MODELES_TITRE)("%s : non vide, prime sur les 8 sections, rappelle les interdits", (m) => {
    for (const c of [consigneFormePlan(m), consigneFormeCorps(m)]) {
      expect(c.length).toBeGreaterThan(0);
      expect(c).toContain("PRIME sur la progression en 8 sections");
      expect(c).toMatch(/hype/);
      expect(c).toMatch(/prix en dur/);
      expect(c).toMatch(/invention/);
      expect(c).toMatch(/chiffre sans source/);
    }
  });
  it("comparatif impose un <table>, guide des <h2> « Étape n »", () => {
    expect(consigneFormePlan("comparatif")).toContain("<table");
    expect(consigneFormeCorps("comparatif")).toContain("<thead>");
    for (const c of [consigneFormePlan("guide"), consigneFormeCorps("guide")]) {
      expect(c).toContain("<h2>Étape 1 : verbe d'action");
      expect(c).toContain("3 au moins");
    }
  });
});

describe("consigneFormeCorps par tranche", () => {
  it("un seul appel = consigne complète ; sans tranche idem", () => {
    expect(consigneFormeCorps("comparatif", { isFirst: true, isLast: true })).toBe(
      consigneFormeCorps("comparatif"),
    );
  });
  it("tranche sans l'élément principal : version courte", () => {
    expect(consigneFormeCorps("comparatif", { isFirst: true, isLast: false })).not.toContain(
      "<table",
    );
  });
  it("guide : les étapes courent sur toutes les tranches", () => {
    for (const tranche of [
      { isFirst: true, isLast: false },
      { isFirst: false, isLast: true },
    ])
      expect(consigneFormeCorps("guide", tranche)).toBe(consigneFormeCorps("guide"));
  });
});

describe("sélection : critères à l'ouverture, tableau de synthèse à la fin", () => {
  it("un seul appel les demande tous les deux", () => {
    const c = consigneFormeCorps("selection");
    expect(c).toContain("critères de choix");
    expect(c).toContain("<h2>Le tableau récapitulatif des options</h2>");
  });
  it("en tranches : le tableau seulement dans la dernière", () => {
    const debut = consigneFormeCorps("selection", { isFirst: true, isLast: false });
    const fin = consigneFormeCorps("selection", { isFirst: false, isLast: true });
    expect(debut).toContain("critères de choix");
    expect(debut).not.toContain("<table>");
    expect(fin).toContain("<h2>Le tableau récapitulatif des options</h2>");
    expect(fin).not.toContain("critères de choix");
  });
});

describe("comparatif et définition : blocs demandés pour les prochains articles", () => {
  it("comparatif : « Quand choisir A, quand choisir B »", () => {
    expect(consigneFormeCorps("comparatif")).toContain("Quand choisir A, quand choisir B");
  });
  it("définition : termes liés, demandés à la tranche qui termine", () => {
    expect(consigneFormeCorps("definition")).toContain("<h2>Les termes liés à connaître</h2>");
    expect(consigneFormeCorps("definition", { isFirst: true, isLast: false })).not.toContain(
      "Les termes liés à connaître",
    );
    expect(consigneFormeCorps("definition", { isFirst: false, isLast: true })).toContain(
      "Les termes liés à connaître",
    );
  });
});
