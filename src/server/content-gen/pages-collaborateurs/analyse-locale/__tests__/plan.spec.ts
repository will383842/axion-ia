import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { blocPlanPourRedacteur, memeMotCle, validerPlan, type ContexteValidation } from "../plan";

const ctx: ContexteValidation = {
  villesAutorisees: ["Villeurbanne", "Vénissieux", "Caluire-et-Cuire"],
  villeMasquee: null,
  prisDepartement: [["intelligence artificielle pour artisans", "formation ia artisans lyon"]],
};
const bon = {
  motsCles: ["journee ia commerces de proximité", "assistant ia pour boutiques"],
  angle: "Une page pour les commerces de proximité du Rhône qui veulent gagner du temps.",
  villes: ["Villeurbanne", "venissieux"],
};

describe("validerPlan", () => {
  it("accepte un plan valide et remet les villes à leur écriture canonique", () => {
    const r = validerPlan(bon, ctx);
    expect(r).toEqual({ ok: true, plan: { ...bon, villes: ["Villeurbanne", "Vénissieux"] } });
  });
  it("deux fiches du même département ne reçoivent pas le même mot-clé principal", () => {
    const r = validerPlan(
      { ...bon, motsCles: ["intelligence artificielle pour artisans", "ia artisans"] },
      ctx,
    );
    expect(r).toEqual({ ok: false, code: "mot_pris" });
    expect(
      memeMotCle(
        "L'intelligence artificielle pour les artisans",
        "intelligence artificielle pour artisans",
      ),
    ).toBe(true);
    expect(memeMotCle("formation ia pme", "formation ia artisans")).toBe(false);
  });
  it("le mot-clé pris ne bloque que le premier : un voisin en second est permis", () => {
    const r = validerPlan(
      { ...bon, motsCles: [bon.motsCles[0]!, "formation ia artisans lyon"] },
      ctx,
    );
    expect(r.ok).toBe(true);
  });
  it("refuse une ville hors liste, trop de villes, une forme fausse", () => {
    expect(validerPlan({ ...bon, villes: ["Paris"] }, ctx)).toEqual({ ok: false, code: "villes" });
    expect(validerPlan({ ...bon, motsCles: ["seul"] }, ctx)).toEqual({
      ok: false,
      code: "mots_cles",
    });
    expect(validerPlan({ ...bon, motsCles: ["a b c d e f g", "ia pme"] }, ctx)).toEqual({
      ok: false,
      code: "mots_cles",
    });
    expect(validerPlan("x", ctx)).toEqual({ ok: false, code: "forme" });
    expect(validerPlan({ ...bon, angle: "court" }, ctx)).toEqual({ ok: false, code: "angle" });
  });
  it.each([
    "Une page indépendante pour les artisans du Rhône depuis hier.",
    "Une page pour les artisans depuis 2023 dans le Rhône entier.",
    "Une page pour les artisans : Aucun gain garanti, mais du temps.",
    "Une page pour les artisans, générée par IA, dans le Rhône.",
    "Une page Axion-IA pour les artisans du Rhône et leurs équipes.",
    "Une page pour les artisans de Grenoble et du Rhône voisin.",
  ])("refuse un interdit de communication : %s", (angle) => {
    expect(validerPlan({ ...bon, angle }, ctx)).toEqual({ ok: false, code: "interdit" });
  });
  it("Grenoble reste permis pour une personne de Grenoble", () => {
    const r = validerPlan(
      { ...bon, angle: "Une page pour les artisans de Grenoble qui veulent gagner du temps." },
      { ...ctx, grenobleAutorise: true },
    );
    expect(r.ok).toBe(true);
  });
  it("refuse une coordonnée", () => {
    expect(
      validerPlan({ ...bon, angle: "Ecrire à jean@exemple.fr pour les artisans du Rhône." }, ctx),
    ).toEqual({
      ok: false,
      code: "coordonnee",
    });
  });
  it("une ville masquée n'apparaît nulle part", () => {
    const r = validerPlan(
      { ...bon, villes: [], motsCles: ["journee ia à Lyon", "assistant ia boutiques"] },
      { ...ctx, villeMasquee: "Lyon", villesAutorisees: [] },
    );
    expect(r).toEqual({ ok: false, code: "ville_masquee" });
  });
  it("le bloc pour le rédacteur ne porte ni nom ni coordonnée", () => {
    const b = blocPlanPourRedacteur(bon);
    expect(b).toContain("journee ia commerces de proximité");
    expect(b).toContain("Villeurbanne, venissieux");
  });
  it("refuse un mot-clé ou un angle contenant un nom connu (code nom)", () => {
    const c = { ...ctx, nomsConnus: ["Marie", "Cabinet Dupont"] };
    const base = {
      motsCles: ["journee ia commerces", "assistant ia boutiques"],
      angle: "Une page pour les commerces de proximité qui veulent gagner du temps.",
      villes: [],
    };
    expect(
      validerPlan({ ...base, motsCles: ["marie ia lyon", "assistant ia boutiques"] }, c),
    ).toEqual({
      ok: false,
      code: "nom",
    });
    expect(validerPlan({ ...base, angle: base.angle + " Avec Marie." }, c)).toEqual({
      ok: false,
      code: "nom",
    });
    expect(validerPlan(base, c).ok).toBe(true);
  });
});

describe("validerPlan : formation en dernier", () => {
  const avec = (premier: string, textesPersonne?: string[]) =>
    validerPlan(
      { ...bon, motsCles: [premier, "assistant ia pour boutiques"] },
      textesPersonne === undefined ? ctx : { ...ctx, textesPersonne },
    );
  it("rejette « formation ia pme » sans justification", () => {
    expect(avec("formation ia pme", ["Je conseille les artisans"])).toEqual({
      ok: false,
      code: "formation_non_justifiee",
    });
    expect(avec("formation ia pme")).toEqual({ ok: false, code: "formation_non_justifiee" });
  });
  it("rejette « former des equipes ia » et les formes conjuguées", () => {
    for (const k of ["former des equipes ia", "formez vos equipes ia", "equipes formees ia"]) {
      expect(avec(k, [])).toEqual({ ok: false, code: "formation_non_justifiee" });
    }
  });
  it("accepte « transformation ia pme » (mot entier seulement)", () => {
    expect(avec("transformation ia pme", []).ok).toBe(true);
  });
  it("accepte « journee ia entreprise »", () => {
    expect(avec("journee ia entreprise", []).ok).toBe(true);
  });
  it("accepte formation quand la personne l'a écrit", () => {
    expect(avec("formation ia pme", ["Je suis formatrice en IA"]).ok).toBe(true);
  });
  it("ne contrôle que le premier mot-clé", () => {
    const r = validerPlan({ ...bon, motsCles: ["journee ia entreprise", "formation ia pme"] }, ctx);
    expect(r.ok).toBe(true);
  });
});
