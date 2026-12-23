import { describe, expect, it } from "vitest";
import { accorder, enDixMilliemes as dm, type Cumuls } from "../decider";
import { MARGE_TOUR_USD, MINIMUM_UTILE_USD, plafondsEquipe } from "../../plafonds";

// Plafonds de TEST, injectés (les vrais sont des variables d'environnement, jamais dans le dépôt).
const PF = { passage: 18, jour: 18, semaine: 22, mois: 47 } as const;

const zero: Cumuls = { passage: 0, jour: 0, semaine: 0, mois: 0 };
const avec = (c: Partial<Record<keyof Cumuls, number>>): Cumuls => ({
  passage: dm(c.passage ?? 0),
  jour: dm(c.jour ?? 0),
  semaine: dm(c.semaine ?? 0),
  mois: dm(c.mois ?? 0),
});

describe("plafonds de l'équipe (L-1)", () => {
  it("marge d'un tour et minimum utile (= deux marges)", () => {
    expect(MARGE_TOUR_USD).toBe(3);
    expect(MINIMUM_UTILE_USD).toBe(2 * MARGE_TOUR_USD);
  });
  it("plafonds lus dans l'environnement ; un seul absent ou invalide ⇒ null", () => {
    const env = {
      SEO_EQUIPE_PLAFOND_PASSAGE_USD: "12",
      SEO_EQUIPE_PLAFOND_JOUR_USD: "6.5",
      SEO_EQUIPE_PLAFOND_SEMAINE_USD: "25",
      SEO_EQUIPE_PLAFOND_MENSUEL_USD: "40",
    };
    expect(plafondsEquipe(env)).toEqual({ passage: 12, jour: 6.5, semaine: 25, mois: 40 });
    expect(plafondsEquipe({})).toBeNull();
    for (const k of Object.keys(env))
      for (const v of [undefined, "", "0", "abc"])
        expect(plafondsEquipe({ ...env, [k]: v }), `${k}=${v}`).toBeNull();
  });
  it("plafonds absents ⇒ refus `plafonds_absents`, quelle que soit la demande (échec FERMÉ)", () => {
    expect(accorder(zero, 18, null)).toEqual({ refus: "plafonds_absents" });
    expect(accorder(zero, 1, null)).toEqual({ refus: "plafonds_absents" });
  });
});

describe("accorder — bornes de chaque plafond", () => {
  it("rien de dépensé : la demande de 18 $ est accordée entière", () => {
    expect(accorder(zero, 18, PF)).toEqual({ accordeUsd: 18, accordeDM: 180000 });
  });
  it("passage : 16 $ déjà dépensés ⇒ compte B refusé (reste 2 $ < 6 $)", () => {
    expect(accorder(avec({ passage: 16 }), 18, PF)).toEqual({ refus: "plafond_passage" });
  });
  it("passage : 12 $ dépensés ⇒ accordé 6,00 (exactement le minimum)", () => {
    expect(accorder(avec({ passage: 12 }), 18, PF)).toEqual({ accordeUsd: 6, accordeDM: 60000 });
  });
  it("passage : 12,01 $ dépensés ⇒ 5,99 < 6 ⇒ refus", () => {
    expect(accorder(avec({ passage: 12.01 }), 18, PF)).toEqual({ refus: "plafond_passage" });
  });
  it("jour : 12,01 $ ⇒ accordé 5,99 < 6 ⇒ refus plafond_jour", () => {
    expect(accorder(avec({ jour: 12.01 }), 18, PF)).toEqual({ refus: "plafond_jour" });
  });
  it("jour : 12,00 $ ⇒ accordé 6,00", () => {
    expect(accorder(avec({ jour: 12 }), 18, PF)).toMatchObject({ accordeUsd: 6 });
  });
  it("semaine : 16,01 $ ⇒ 5,99 ⇒ refus plafond_semaine ; 16,00 ⇒ 6,00", () => {
    expect(accorder(avec({ semaine: 16.01 }), 18, PF)).toEqual({ refus: "plafond_semaine" });
    expect(accorder(avec({ semaine: 16 }), 18, PF)).toMatchObject({ accordeUsd: 6 });
  });
  it("mois : 46,99 $ + demande 18 ⇒ accordé 0,01 < 6 ⇒ refus plafond_mois", () => {
    expect(accorder(avec({ mois: 46.99 }), 18, PF)).toEqual({ refus: "plafond_mois" });
  });
  it("mois : 41,00 $ ⇒ accordé 6,00 (exactement le minimum) ; 41,01 ⇒ refus", () => {
    expect(accorder(avec({ mois: 41 }), 18, PF)).toMatchObject({ accordeUsd: 6 });
    expect(accorder(avec({ mois: 41.01 }), 18, PF)).toEqual({ refus: "plafond_mois" });
  });
  it("mois à 47 $ pile ou au-dessus : refus, jamais d'accordé négatif", () => {
    expect(accorder(avec({ mois: 47 }), 18, PF)).toEqual({ refus: "plafond_mois" });
    expect(accorder(avec({ mois: 62 }), 18, PF)).toEqual({ refus: "plafond_mois" });
  });
  it("semaine ET mois franchis le même jour : le plus petit reste gagne", () => {
    // semaine : reste 10 ; mois : reste 8 ⇒ 8, motif mois
    expect(accorder(avec({ semaine: 12, mois: 39 }), 18, PF)).toEqual({
      accordeUsd: 8,
      accordeDM: 80000,
    });
    // semaine : reste 5 ; mois : reste 8 ⇒ refus semaine
    expect(accorder(avec({ semaine: 17, mois: 39 }), 18, PF)).toEqual({ refus: "plafond_semaine" });
  });
  it("demande inférieure au reste : accordée telle quelle ; sous le minimum : budget_insuffisant", () => {
    expect(accorder(zero, 12.5, PF)).toMatchObject({ accordeUsd: 12.5 });
    expect(accorder(zero, 5.99, PF)).toEqual({ refus: "budget_insuffisant" });
    expect(accorder(zero, 6, PF)).toMatchObject({ accordeUsd: 6 });
  });
  it("une demande supérieure au plafond du passage est ramenée à 18 $", () => {
    expect(accorder(zero, 500, PF)).toMatchObject({ accordeUsd: 18 });
  });
  it("arrondi au CENT INFÉRIEUR (17,999 ⇒ 17,99)", () => {
    expect(accorder(zero, 17.999, PF)).toEqual({ accordeUsd: 17.99, accordeDM: 179900 });
    expect(accorder(avec({ mois: 29.0004 }), 18, PF)).toMatchObject({ accordeUsd: 17.99 });
  });
  it.each([
    ["négative", -5],
    ["zéro", 0],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["chaîne", "18"],
    ["null", null],
    ["objet", {}],
  ])("demande %s ⇒ entree_invalide", (_n, v) => {
    expect(accorder(zero, v, PF)).toEqual({ refus: "entree_invalide" });
  });
  it("cumuls invalides (négatif, NaN, non entier) ⇒ entree_invalide (échec fermé)", () => {
    expect(accorder({ ...zero, mois: -1 }, 18, PF)).toEqual({ refus: "entree_invalide" });
    expect(accorder({ ...zero, jour: Number.NaN }, 18, PF)).toEqual({ refus: "entree_invalide" });
    expect(accorder({ ...zero, semaine: 1.5 }, 18, PF)).toEqual({ refus: "entree_invalide" });
  });
  it("jamais plus que le reste de CHAQUE plafond, sur une grille de cumuls", () => {
    for (let c = 0; c <= 90; c += 0.37) {
      const r = accorder(avec({ passage: c, jour: c, semaine: c, mois: c }), 18, PF);
      if ("accordeUsd" in r) {
        expect(c + r.accordeUsd).toBeLessThanOrEqual(PF.jour + 1e-9);
        expect(r.accordeUsd).toBeGreaterThanOrEqual(MINIMUM_UTILE_USD);
      }
    }
  });
});
