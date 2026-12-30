/**
 * Garde de la liste unique des villes indexées (`villes-indexees.ts`, 18/11/2026).
 * 72 pages locales indexées = 1 hub + 18 régions + 53 villes (fiche qui passe la porte, ou ≥ 100 000 habitants).
 */
import { describe, it, expect } from "vitest";

import {
  VILLES_INDEXEES_SLUGS,
  VILLES_INDEXEES,
  VILLES_HORS_MAILLAGE,
  estCitableDansLeMaillage,
  siegeJamaisEnTeteNiSeul,
} from "../villes-indexees";
import { VILLES_CORE, isVilleIndexable, getVillesCitablesMaillage } from "../core";
import { villesPrincipalesIndexees } from "../principales-region";
import { getNearbyVilles, getNearbyVillesExtended } from "@/lib/geo";
import { getIndexableRegions } from "@/content/regions";
import { villePasseLaPorte } from "../qualite-indexation";

const ATTENDUES = [
  "paris",
  "saint-denis",
  "boulogne-billancourt",
  "montreuil",
  "argenteuil",
  "asnieres-sur-seine",
  "aubervilliers",
  "aulnay-sous-bois",
  "colombes",
  "courbevoie",
  "marseille",
  "nice",
  "cannes",
  "toulon",
  "aix-en-provence",
  "avignon",
  "lyon",
  "saint-etienne",
  "villeurbanne",
  "grenoble",
  "clermont-ferrand",
  "annecy",
  "romans-sur-isere",
  "toulouse",
  "montpellier",
  "nimes",
  "perpignan",
  "nantes",
  "angers",
  "le-mans",
  "strasbourg",
  "reims",
  "metz",
  "mulhouse",
  "nancy",
  "bordeaux",
  "limoges",
  "lille",
  "amiens",
  "dunkerque",
  "tourcoing",
  "rennes",
  "brest",
  "le-havre",
  "rouen",
  "caen",
  "dijon",
  "besancon",
  "tours",
  "saint-chamond",
  "montelimar",
  "poitiers",
  "orleans",
];

describe("villes-indexees · la liste contient exactement les pages prévues", () => {
  it("53 villes, sans doublon, exactement celles attendues", () => {
    expect(VILLES_INDEXEES_SLUGS).toHaveLength(53);
    expect(new Set(VILLES_INDEXEES_SLUGS).size).toBe(53);
    expect([...VILLES_INDEXEES_SLUGS].sort()).toEqual([...ATTENDUES].sort());
  });

  it("72 pages locales : hub + 18 régions + 53 villes", () => {
    expect(getIndexableRegions()).toHaveLength(18);
    expect(1 + getIndexableRegions().length + VILLES_INDEXEES_SLUGS.length).toBe(72);
  });

  it("chaque ville existe, a 100 000 habitants ou plus ou une fiche qui passe la porte", () => {
    for (const slug of VILLES_INDEXEES_SLUGS) {
      const v = VILLES_CORE.find((x) => x.slug === slug);
      expect(v, `ville inconnue : ${slug}`).toBeDefined();
      expect(v!.population >= 100_000 || villePasseLaPorte(slug), slug).toBe(true);
    }
  });

  it("toutes les communes de 100 000 habitants ou plus sont dans la liste (pas d'Ajaccio)", () => {
    const grandes = VILLES_CORE.filter((v) => v.population >= 100_000).map((v) => v.slug);
    // La liste peut compter des communes plus petites dont la fiche passe la porte (test ci-dessus).
    for (const slug of grandes) expect(VILLES_INDEXEES.has(slug), slug).toBe(true);
    expect(VILLES_INDEXEES.has("ajaccio")).toBe(false);
  });

  it("isVilleIndexable est vrai pour la liste et faux pour toutes les autres villes", () => {
    for (const v of VILLES_CORE) {
      expect(isVilleIndexable(v.slug), v.slug).toBe(VILLES_INDEXEES.has(v.slug));
    }
    for (const slug of ["acheres", "versailles", "ajaccio", "rueil-malmaison"]) {
      expect(isVilleIndexable(slug), slug).toBe(false);
    }
    for (const slug of ["paris", "lyon", "brest", "le-havre", "montreuil", "grenoble"]) {
      expect(isVilleIndexable(slug), slug).toBe(true);
    }
  });

  it("28/12/2026 : plus aucune ville hors maillage, Grenoble est citable comme les autres", () => {
    expect(VILLES_HORS_MAILLAGE.size).toBe(0);
    expect(estCitableDansLeMaillage("grenoble")).toBe(true);
    expect(estCitableDansLeMaillage("lyon")).toBe(true);
    const citables = getVillesCitablesMaillage().map((v) => v.slug);
    expect(citables).toHaveLength(VILLES_INDEXEES_SLUGS.length);
    expect(citables.indexOf("grenoble")).toBeGreaterThan(0);
  });
});

describe("le siège n'est ni en tête ni seul dans une liste de villes", () => {
  const ordonner = (l: string[]) => siegeJamaisEnTeteNiSeul(l, (s) => s);

  it("en tête, il passe juste après la première ville ; seul, il n'est pas listé", () => {
    expect(ordonner(["grenoble", "lyon", "annecy"])).toEqual(["lyon", "grenoble", "annecy"]);
    expect(ordonner(["lyon", "annecy", "grenoble"])).toEqual(["lyon", "annecy", "grenoble"]);
    expect(ordonner(["grenoble"])).toEqual([]);
    expect(ordonner(["lyon"])).toEqual(["lyon"]);
    expect(ordonner([])).toEqual([]);
  });

  const grenoble = VILLES_CORE.find((v) => v.slug === "grenoble")!;
  const verifier = (liste: string[], quoi: string) => {
    if (!liste.includes("grenoble")) return;
    expect(liste.length, quoi).toBeGreaterThan(1);
    expect(liste[0], quoi).not.toBe("grenoble");
  };

  it("voisines (geo) : depuis chaque commune de l'Isère et chaque ville indexée", () => {
    const origines = VILLES_CORE.filter(
      (v) => v.departement === grenoble.departement || VILLES_INDEXEES.has(v.slug),
    );
    let presentes = 0;
    for (const v of origines) {
      for (const options of [{}, { indexeesSeulement: true }, { sameRegion: v.region }]) {
        const liste = getNearbyVilles(v.geo, 6, { excludeSlug: v.slug, ...options }).map(
          (p) => p.ville.slug,
        );
        if (liste.includes("grenoble")) presentes++;
        verifier(liste, v.slug);
      }
      for (const [quoi, bac] of Object.entries(getNearbyVillesExtended(v))) {
        verifier(
          (bac as ReturnType<typeof getNearbyVilles>).map((p) => p.ville.slug),
          `${v.slug} ${quoi}`,
        );
      }
    }
    expect(presentes).toBeGreaterThan(10);
    // Une seule place : la première ville reste, jamais le siège.
    expect(getNearbyVilles(grenoble.geo, 1).map((p) => p.ville.slug)).not.toEqual(["grenoble"]);
  });

  it("page région : « villes principales » d'Auvergne-Rhône-Alpes", () => {
    const liste = villesPrincipalesIndexees(
      VILLES_CORE.filter((v) => v.region === grenoble.region),
      12,
    ).map((v) => v.slug);
    expect(liste).toContain("grenoble");
    verifier(liste, "region");
    expect(villesPrincipalesIndexees([grenoble], 12)).toEqual([]);
  });

  it("chaque ville indexée reste dans la liste citable (aucune page ne sort du maillage)", () => {
    const citables = new Set(getVillesCitablesMaillage().map((v) => v.slug));
    for (const slug of VILLES_INDEXEES_SLUGS) expect(citables.has(slug), slug).toBe(true);
  });
});
