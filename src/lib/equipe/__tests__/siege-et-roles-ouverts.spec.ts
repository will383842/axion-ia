import { describe, expect, it } from "vitest";

import { rolesOuverts } from "../role-ouvert";
import { SIEGE, libelleSiege, positionSiege, siegeDansZone } from "../siege";
import { typesDeRepli, type TypeCollaborateur } from "../types-collaborateur";
import { fichesCarteDepuisPoints } from "../hub";

const type = (slug: string, o: Partial<TypeCollaborateur> = {}): TypeCollaborateur => ({
  slug,
  hubSlug: null,
  libelleInterne: slug,
  libellePublic: `${slug}s`,
  titreHub: slug,
  phraseHub: "",
  faq: [],
  jetonCouleur: "plum",
  forme: "hexagone",
  ordre: 100,
  actif: true,
  ...o,
});

describe("siège", () => {
  it("est à Grenoble (38), sur la carte, avec Williams Jullin, CEO, Direction", () => {
    expect(SIEGE.departement).toBe("38");
    expect(positionSiege()).not.toBeNull();
    expect(libelleSiege()).toBe("Siège d'Axion-IA.com, Grenoble : Williams Jullin, CEO, Direction");
    expect(SIEGE.responsable.categorie).toBe("direction");
  });
  it("figure sans filtre, en Isère et en Auvergne-Rhône-Alpes, pas ailleurs", () => {
    expect(siegeDansZone()).toBe(true);
    expect(siegeDansZone({ departement: "38" })).toBe(true);
    expect(siegeDansZone({ departement: "13" })).toBe(false);
    expect(siegeDansZone({ region: "auvergne-rhone-alpes" })).toBe(true);
    expect(siegeDansZone({ region: "bretagne" })).toBe(false);
  });
});

describe("rôles ouverts", () => {
  it("un type créé en console devient un rôle ; les catégories du code et les types retirés non", () => {
    const r = rolesOuverts([
      ...typesDeRepli(),
      type("comptable", { jetonCouleur: "sage", forme: "losange" }),
      type("retire", { actif: false }),
    ]);
    expect([...r.keys()]).toEqual(["comptable"]);
    expect(r.get("comptable")).toMatchObject({ jeton: "sage", forme: "losange" });
  });
  it("la fiche de carte d'un membre de ce type porte son rôle", () => {
    const roles = rolesOuverts([type("comptable")]);
    const points = [
      {
        slug: "alice",
        firstName: "Alice",
        category: "comptable",
        citySlug: null,
        afficherVille: false,
        locationLabel: null,
        departmentCode: "69",
        latitude: null,
        longitude: null,
      },
    ];
    const [f] = fichesCarteDepuisPoints(points, [], false, roles);
    expect(f?.roleOuvert?.slug).toBe("comptable");
    const [g] = fichesCarteDepuisPoints(points, [], false);
    expect(g?.roleOuvert).toBeUndefined();
  });
});

describe("libellé public d'un rôle ouvert", () => {
  it("n'expose jamais libelleInterne : libellé fixe, pluriel = libellePublic", () => {
    const r = rolesOuverts([type("comptable", { libelleInterne: "SECRET console interne" })]);
    const role = r.get("comptable");
    expect(role?.libelle).toBe("Collaborateur");
    expect(role?.libellePluriel).toBe("comptables");
    expect(JSON.stringify(role)).not.toContain("SECRET");
  });
});

describe("couleur d'un rôle ouvert", () => {
  it("un jeton hors liste fermée retombe sur mocha (jamais injecté tel quel dans le CSS)", async () => {
    const { couleurRoleOuvert } = await import("../role-ouvert");
    expect(couleurRoleOuvert({ jeton: "sage" })).toBe("var(--color-sage)");
    expect(couleurRoleOuvert({ jeton: "red);x:(" })).toBe("var(--color-mocha)");
  });
});
