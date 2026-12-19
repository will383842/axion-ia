import { describe, expect, it } from "vitest";

import {
  LIBELLES_NATURE_PRODUIT,
  NATURES_PRODUIT,
  extensionLigneProduit,
  ficheProduitV1,
  optionDevisV1,
  optionsDevisV1,
  peutEtreActive,
  totalMinimalPositif,
} from "./fiche-produit";

const livrable = { nom: "Support", benefice: "Réutilisable", inclusBonus: false };
const fiche = (over: Record<string, unknown> = {}) => ({
  v: 1,
  avantages: ["a", "b", "c"],
  livrables: [livrable],
  ...over,
});
const produit = (over: Record<string, unknown> = {}) => ({
  nature: "audit",
  prixPublicHtCents: 100_000,
  offreSiteId: null,
  fiche: fiche(),
  ...over,
});
const option = (over: Record<string, unknown> = {}) => ({
  code: "o1",
  libelle: "Option",
  benefice: "Gain",
  deltaHtCents: 1000,
  unite: "forfait",
  quantiteMax: 1,
  cocheParDefaut: false,
  ...over,
});

describe("natures", () => {
  it("chaque nature a un libellé français", () => {
    for (const n of NATURES_PRODUIT) expect(LIBELLES_NATURE_PRODUIT[n].length).toBeGreaterThan(0);
    expect(Object.keys(LIBELLES_NATURE_PRODUIT).sort()).toEqual([...NATURES_PRODUIT].sort());
  });
});

describe("ficheProduitV1", () => {
  it("accepte un brouillon vide (0 avantage)", () => {
    expect(ficheProduitV1.safeParse({ v: 1 }).success).toBe(true);
  });
  it("refuse plus de 3 avantages et plus de 3 chiffres clés", () => {
    expect(ficheProduitV1.safeParse(fiche({ avantages: ["a", "b", "c", "d"] })).success).toBe(
      false,
    );
    const c = { valeur: "1", libelle: "x" };
    expect(ficheProduitV1.safeParse(fiche({ chiffresCles: [c, c, c, c] })).success).toBe(false);
  });
  it("refuse acompte hors 0-100, montant de composant négatif ou décimal", () => {
    expect(ficheProduitV1.safeParse(fiche({ acompteParDefautPct: 101 })).success).toBe(false);
    const comp = { libelle: "x", nature: "audit", montantHtCents: -1 };
    expect(ficheProduitV1.safeParse(fiche({ composants: [comp] })).success).toBe(false);
    expect(
      ficheProduitV1.safeParse(fiche({ composants: [{ ...comp, montantHtCents: 1.5 }] })).success,
    ).toBe(false);
  });
  it("refuse une version ou une nature de composant inconnue", () => {
    expect(ficheProduitV1.safeParse({ v: 2 }).success).toBe(false);
    const comp = { libelle: "x", nature: "magie", montantHtCents: 1 };
    expect(ficheProduitV1.safeParse(fiche({ composants: [comp] })).success).toBe(false);
  });
});

describe("peutEtreActive", () => {
  it("activable : 3 avantages, 1 livrable", () => {
    expect(peutEtreActive(produit())).toEqual([]);
  });
  it("refuse moins de 3 avantages", () => {
    expect(peutEtreActive(produit({ fiche: fiche({ avantages: ["a", "b"] }) }))[0]).toMatch(
      /3 avantages/,
    );
  });
  it("refuse sans livrable", () => {
    expect(peutEtreActive(produit({ fiche: fiche({ livrables: [] }) }))[0]).toMatch(/livrable/);
  });
  it("refuse une nature inconnue", () => {
    expect(peutEtreActive(produit({ nature: "x" })).join(" ")).toMatch(/inconnue/);
  });
  it("refuse une fiche illisible", () => {
    expect(peutEtreActive(produit({ fiche: { v: 9 } }))).toEqual([
      "La fiche est illisible ou invalide.",
    ]);
  });
  it("journée : composants obligatoires", () => {
    expect(peutEtreActive(produit({ nature: "journee", offreSiteId: "x" })).join(" ")).toMatch(
      /composants/,
    );
  });
  it("journée : la somme des composants doit égaler le prix", () => {
    const comps = [
      { libelle: "a", nature: "conseil", montantHtCents: 60_000 },
      { libelle: "b", nature: "conseil", montantHtCents: 30_000 },
    ];
    const p = produit({ nature: "journee", offreSiteId: "x", fiche: fiche({ composants: comps }) });
    expect(peutEtreActive(p).join(" ")).toMatch(/somme des composants/);
    const ok = { ...p, prixPublicHtCents: 90_000 };
    expect(peutEtreActive(ok)).toEqual([]);
  });
  it("journée sans prix : refusée", () => {
    const comps = [{ libelle: "a", nature: "conseil", montantHtCents: 1 }];
    const p = produit({
      nature: "journee",
      prixPublicHtCents: null,
      fiche: fiche({ composants: comps }),
    });
    expect(peutEtreActive(p).join(" ")).toMatch(/prix public/);
  });
  it("formation (directe ou en composant) sans offre du site : refusée", () => {
    expect(peutEtreActive(produit({ nature: "formation" })).join(" ")).toMatch(/offre du site/);
    const comps = [{ libelle: "a", nature: "formation", montantHtCents: 1 }];
    expect(peutEtreActive(produit({ fiche: fiche({ composants: comps }) })).join(" ")).toMatch(
      /offre du site/,
    );
    expect(peutEtreActive(produit({ nature: "formation", offreSiteId: "id" }))).toEqual([]);
  });
});

describe("optionDevisV1", () => {
  it("accepte une option valide, refuse delta décimal, hors borne, quantiteMax 0, unité inconnue", () => {
    expect(optionDevisV1.safeParse(option()).success).toBe(true);
    expect(optionDevisV1.safeParse(option({ deltaHtCents: 1.5 })).success).toBe(false);
    expect(optionDevisV1.safeParse(option({ deltaHtCents: 100_000_001 })).success).toBe(false);
    expect(optionDevisV1.safeParse(option({ deltaHtCents: -100_000_001 })).success).toBe(false);
    expect(optionDevisV1.safeParse(option({ deltaHtCents: -100_000_000 })).success).toBe(true);
    expect(optionDevisV1.safeParse(option({ quantiteMax: 0 })).success).toBe(false);
    expect(optionDevisV1.safeParse(option({ unite: "jour" })).success).toBe(false);
  });
  it("max 10 options par devis, codes uniques", () => {
    const dix = Array.from({ length: 10 }, (_, i) => option({ code: `o${i}` }));
    expect(optionsDevisV1.safeParse(dix).success).toBe(true);
    expect(optionsDevisV1.safeParse([...dix, option({ code: "o10" })]).success).toBe(false);
    expect(optionsDevisV1.safeParse([option(), option()]).success).toBe(false);
  });
});

describe("totalMinimalPositif", () => {
  it("sans option négative : vrai", () => {
    expect(totalMinimalPositif(0, [{ deltaHtCents: 5000, quantiteMax: 3 }])).toBe(true);
  });
  it("une option négative à quantiteMax peut passer sous 0", () => {
    expect(totalMinimalPositif(10_000, [{ deltaHtCents: -4000, quantiteMax: 2 }])).toBe(true);
    expect(totalMinimalPositif(10_000, [{ deltaHtCents: -4000, quantiteMax: 3 }])).toBe(false);
  });
  it("combinaison de plusieurs options négatives : on les cumule toutes", () => {
    const opts = [
      { deltaHtCents: -6000, quantiteMax: 1 },
      { deltaHtCents: -5000, quantiteMax: 1 },
    ];
    expect(totalMinimalPositif(10_000, opts)).toBe(false);
    expect(totalMinimalPositif(11_000, opts)).toBe(true);
  });
  it("les options positives ne compensent pas", () => {
    const opts = [
      { deltaHtCents: -6000, quantiteMax: 2 },
      { deltaHtCents: 99_999, quantiteMax: 5 },
    ];
    expect(totalMinimalPositif(10_000, opts)).toBe(false);
  });
});

describe("extension de ligne", () => {
  it("une ligne libre n'a aucun champ requis", () => {
    expect(extensionLigneProduit.safeParse({}).success).toBe(true);
  });
  it("refuse une nature inconnue", () => {
    expect(extensionLigneProduit.safeParse({ nature: "x" }).success).toBe(false);
  });
});
