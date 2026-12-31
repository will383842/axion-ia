import { describe, expect, it } from "vitest";
import {
  ALL_KB_FACTS,
  FICHES_NON_ENREGISTREES,
} from "../../../../prisma/seeds/content-gen/seed-kb-facts";
import { resolvePriceTokens } from "@/content/pricing-tokens";
import { verifierDoctrineFiche } from "@/lib/knowledge/banned-words";
import { TITRES_FICHES } from "./titres-fiches";

const AVEC_TITRE = ALL_KB_FACTS.filter((f) => !FICHES_NON_ENREGISTREES.has(f.id));
const ENTREES = Object.entries(TITRES_FICHES);
const nombres = (t: string): string[] => t.match(/\d+(?:[.,]\d+)?/g) ?? [];
/** Montants repris d'une fiche qui ne sont pas des prix : seuil de garantie, amendes, valeur économique. */
const MONTANTS_ADMIS = new Set(["form-082", "audit-030", "ai-act-008"]);

describe("titres et descriptions des fiches", () => {
  it("toutes les fiches sauf les exclues ont une entrée, et rien d'autre", () => {
    expect([...FICHES_NON_ENREGISTREES]).toEqual(["form-087", "form-088"]);
    expect(Object.keys(TITRES_FICHES).sort()).toEqual(AVEC_TITRE.map((f) => f.id).sort());
  });

  it("longueurs : titre 30 à 60, description 110 à 155 (jetons de prix résolus)", () => {
    const hors = ENTREES.flatMap(([id, f]) => {
      const t = resolvePriceTokens(f.titre, "fr").length;
      const d = resolvePriceTokens(f.description, "fr").length;
      return t >= 30 && t <= 60 && d >= 110 && d <= 155 ? [] : [{ id, t, d }];
    });
    expect(hors).toEqual([]);
  });

  it("uniques", () => {
    expect(new Set(ENTREES.map(([, f]) => f.titre.toLowerCase())).size).toBe(ENTREES.length);
    expect(new Set(ENTREES.map(([, f]) => f.description.toLowerCase())).size).toBe(ENTREES.length);
  });

  it("phrase finie, aucune coupe, pas de tiret long, nom complet, aucun terme interdit", () => {
    for (const [id, { titre, description }] of ENTREES) {
      const tout = `${titre} ${description}`;
      expect(description.endsWith("."), id).toBe(true);
      expect(tout, id).not.toMatch(/…|\.\.\.|—|3 à 5/);
      expect(tout, id).not.toMatch(/Axion-IA(?!\.com)/);
      expect(verifierDoctrineFiche({ fait: tout }), id).toEqual([]);
    }
  });

  it("aucun prix en dur", () => {
    for (const [id, { titre, description }] of ENTREES) {
      if (MONTANTS_ADMIS.has(id)) continue;
      expect(`${titre} ${description}`, id).not.toMatch(/\d\s?(?:€|euros?\b|k€|M€)/i);
    }
  });

  it("tout nombre d'un titre ou d'une description existe dans le texte de la fiche", () => {
    const inventes = AVEC_TITRE.flatMap((f) => {
      const source = new Set(nombres(f.text));
      const fiche = TITRES_FICHES[f.id]!;
      return nombres(`${fiche.titre} ${fiche.description}`)
        .filter((n) => !source.has(n))
        .map((n) => `${f.id} : ${n}`);
    });
    expect(inventes).toEqual([]);
  });
});
