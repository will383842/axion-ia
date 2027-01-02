/** Communes : données publiques livrées avec le code, aucun appel réseau. */
// @vitest-environment node
import { statSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  communeConnue,
  communesVoisines,
  distanceKm,
  MAX_COMMUNES,
  proposerCommunes,
  RAYON_VOISINES_KM,
} from "../communes";

const reseau = vi.fn(async () => {
  throw new Error("aucun appel attendu");
});
beforeAll(() => vi.stubGlobal("fetch", reseau));
afterAll(() => {
  expect(reseau).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

const codes = (saisie: string) => proposerCommunes(saisie).map((c) => c.codeInsee);
const dossier = path.resolve("src/features/apporteurs-reseau/annuaire/filtres");

describe("données", () => {
  it("moins de 2 Mo", () => {
    expect(statSync(path.join(dossier, "communes-france.json")).size).toBeLessThan(2_000_000);
  });
});

describe("propositions", () => {
  it("accents, tirets, casse, « St » tolérés", () => {
    for (const saisie of ["Saint-Étienne", "saint etienne", "ST ETIENNE", "st-étienne"])
      expect(codes(saisie)[0]).toBe("42218");
    expect(codes("Ste Foy les Lyon")[0]).toBe("69202");
    expect(codes("l'hay les roses")[0]).toBe("94038");
    expect(codes("L’Haÿ-les-Roses")[0]).toBe("94038");
  });

  it("homonymes distingués par département", () => {
    const r = proposerCommunes("Saint-Denis");
    expect(r[0]).toEqual({ codeInsee: "97411", nom: "Saint-Denis", departement: "974" });
    expect(r).toContainEqual({ codeInsee: "93066", nom: "Saint-Denis", departement: "93" });
    expect(new Set(r.map((c) => c.codeInsee)).size).toBe(r.length);
    expect(r.length).toBeLessThanOrEqual(20);
  });

  it("code postal partagé : toutes ses communes", () => {
    const r = proposerCommunes("01400");
    expect(r.length).toBeGreaterThan(1);
    expect(r.map((c) => c.codeInsee)).toContain("01001");
    expect(r.every((c) => c.departement === "01")).toBe(true);
  });

  it("Paris, Lyon, Marseille : la ville et ses arrondissements", () => {
    expect(codes("Paris")[0]).toBe("75056");
    expect(codes("75015")).toEqual(["75056", "75115"]);
    expect(codes("Lyon 3e")).toContain("69383");
    expect(codes("13008")).toContain("13208");
  });

  it("Corse et outre-mer", () => {
    expect(proposerCommunes("Ajaccio")[0]).toMatchObject({ codeInsee: "2A004", departement: "2A" });
    expect(codes("20200")).toContain("2B033");
    expect(codes("Mamoudzou")[0]).toBe("97611");
  });

  it.each([
    "",
    "   ",
    "a",
    "x".repeat(81),
    "<script>alert(1)</script>",
    "nantes'; DROP TABLE x;--",
    "../../etc/passwd",
    "%",
    ".*",
    "99999",
    "4400",
    "__proto__",
  ])("saisie vide, trop longue, hostile ou sans réponse : %j", (saisie) => {
    expect(proposerCommunes(saisie)).toEqual([]);
  });

  it("valeur qui n'est pas un texte", () => {
    expect(proposerCommunes(undefined as unknown as string)).toEqual([]);
    expect(proposerCommunes(["Nantes"] as unknown as string)).toEqual([]);
  });

  it("commune au nom d'une lettre : trouvée par son nom exact", () => {
    expect(codes("Y")).toEqual(["80829"]);
  });
});

describe("communes voisines", () => {
  it("la ville d'abord, puis par distance croissante, dans le rayon, 50 au plus", () => {
    const r = communesVoisines("44109");
    expect(r[0]).toBe("44109");
    expect(r).toContain("44162"); // Saint-Herblain
    expect(r).not.toContain("35238"); // Rennes
    expect(r.length).toBeLessThanOrEqual(MAX_COMMUNES);
    expect(new Set(r).size).toBe(r.length);
    const d = r.slice(1).map((c) => distanceKm("44109", c)!);
    expect(d).toEqual([...d].sort((a, b) => a - b));
    expect(Math.max(...d)).toBeLessThanOrEqual(RAYON_VOISINES_KM);
  });

  it("zone dense : exactement 50", () => {
    expect(MAX_COMMUNES).toBe(50);
    expect(RAYON_VOISINES_KM).toBe(15);
    expect(communesVoisines("59350")).toHaveLength(50);
  });

  it("commune isolée : peu de voisines, jamais d'ajout au-delà du rayon", () => {
    // Maripasoula (Guyane).
    expect(communesVoisines("97353")).toEqual(["97353"]);
  });

  it("La Réunion : des voisines de La Réunion seulement", () => {
    const r = communesVoisines("97411");
    expect(r.length).toBeGreaterThan(1);
    expect(r.every((c) => c.startsWith("974"))).toBe(true);
  });

  it("Paris : la ville (qui couvre ses arrondissements) puis les communes proches", () => {
    const r = communesVoisines("75056");
    expect(r[0]).toBe("75056");
    expect(r).toHaveLength(50);
    expect(r.filter((c) => /^751/.test(c))).toEqual([]);
    expect(r).toContain("93048"); // Montreuil
    expect(communesVoisines("93048")).toContain("75056");
  });

  it("un arrondissement : le sien d'abord, sa ville, puis les communes proches de la ville", () => {
    for (const [arrondissement, ville] of [
      ["75115", "75056"],
      ["69383", "69123"],
      ["13208", "13055"],
    ] as const) {
      const r = communesVoisines(arrondissement);
      expect(r.slice(0, 2)).toEqual([arrondissement, ville]);
      expect(r.length).toBeLessThanOrEqual(MAX_COMMUNES);
      expect(new Set(r).size).toBe(r.length);
    }
  });

  it("code inconnu ou hostile : rien", () => {
    for (const faux of ["", "00000", "Nantes", "44109 ", "constructor"]) {
      expect(communesVoisines(faux)).toEqual([]);
      expect(communeConnue(faux)).toBe(false);
    }
    expect(communeConnue("44109")).toBe(true);
  });
});
