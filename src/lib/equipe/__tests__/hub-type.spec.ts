import { describe, expect, it } from "vitest";

import { composerHubType, etatDuHub, hubsIndexables, SEUIL_HUB_INDEXABLE } from "../hub-type";
import type { MembrePublic } from "../depuis-membre";
import { indexable, TYPE_APPORTEUR } from "../__fixtures__/hub-type";
import type { PointCarteMembre } from "../collaborateurs";
import type { TypeCollaborateur } from "../types-collaborateur";

/** Publiée mais NON indexable (avatar, aucun élément propre). */
const nonIndexable = (slug: string): MembrePublic =>
  indexable({
    slug,
    photoKind: "avatar",
    photoUrl256: null,
    photoConsentAt: null,
    bioMd: null,
    skills: [],
    websiteUrl: null,
  });

const point = (slug: string): PointCarteMembre => ({
  slug,
  firstName: "X",
  category: "apporteur",
  citySlug: null,
  afficherVille: true,
  locationLabel: "Lyon (69)",
  departmentCode: "69",
  latitude: 45.76,
  longitude: 4.84,
});

describe("composerHubType : seuil de 2 fiches indexables", () => {
  it("0 membre → absent", () => {
    const h = composerHubType(TYPE_APPORTEUR, []);
    expect(h.etat).toBe("absent");
    expect(h.total).toBe(0);
    expect(h.derniereMaj).toBeNull();
  });

  it("1 membre indexable → noindex", () => {
    const h = composerHubType(TYPE_APPORTEUR, [indexable({ slug: "camille-lyon" })]);
    expect(h.etat).toBe("noindex");
    expect(h.fiches.map((f) => f.slug)).toEqual(["camille-lyon"]);
  });

  it("2 membres indexables → indexable", () => {
    const h = composerHubType(TYPE_APPORTEUR, [
      indexable({ slug: "camille-lyon" }),
      indexable({ slug: "thomas-nantes", updatedAt: new Date("2026-12-01") }),
    ]);
    expect(h.etat).toBe("indexable");
    expect(h.total).toBe(2);
    expect(h.derniereMaj?.toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });

  it("3 membres dont 1 sans vraie photo : il compte et est montré (jamais caché)", () => {
    const h = composerHubType(TYPE_APPORTEUR, [
      indexable({ slug: "camille-lyon" }),
      nonIndexable("ines-toulouse"),
      indexable({ slug: "thomas-nantes" }),
    ]);
    expect(h.total).toBe(3);
    expect(h.fiches.map((f) => f.slug)).toContain("ines-toulouse");
    expect(h.etat).toBe("indexable");
  });

  it("2 membres dont 1 sans vraie photo → indexable", () => {
    const h = composerHubType(TYPE_APPORTEUR, [
      indexable({ slug: "camille-lyon" }),
      nonIndexable("ines-toulouse"),
    ]);
    expect(h.etat).toBe("indexable");
  });

  it("ne compte que les membres du type ; Williams et Manon jamais", () => {
    const h = composerHubType(TYPE_APPORTEUR, [
      indexable({ slug: "camille-lyon" }),
      indexable({ slug: "lea-paris", category: "developpeur" }),
      indexable({ slug: "williams" }),
      indexable({ slug: "manon" }),
    ]);
    expect(h.fiches.map((f) => f.slug)).toEqual(["camille-lyon"]);
    expect(h.etat).toBe("noindex");
  });

  it("type inactif ou sans adresse de hub → absent, même avec 3 fiches", () => {
    const m = [
      indexable({ slug: "a-lyon" }),
      indexable({ slug: "b-lyon" }),
      indexable({ slug: "c-lyon" }),
    ];
    expect(composerHubType({ ...TYPE_APPORTEUR, actif: false }, m).etat).toBe("absent");
    expect(composerHubType({ ...TYPE_APPORTEUR, hubSlug: null }, m).etat).toBe("absent");
  });

  it("carte : seulement les fiches montrées qui ont un point", () => {
    const h = composerHubType(
      TYPE_APPORTEUR,
      [indexable({ slug: "camille-lyon" }), nonIndexable("ines-toulouse")],
      [point("camille-lyon"), point("ines-toulouse")],
    );
    expect(h.fichesCarte.map((f) => f.slug)).toEqual(["camille-lyon", "ines-toulouse"]);
  });

  it("un nouveau type (inconnu du code) suit la même règle", () => {
    const comptable: TypeCollaborateur = {
      ...TYPE_APPORTEUR,
      slug: "comptable",
      hubSlug: "comptabilite",
    };
    const h = composerHubType(comptable, [
      indexable({ slug: "anne-lyon", category: "comptable" }),
      indexable({ slug: "paul-lyon", category: "comptable" }),
    ]);
    expect(h.etat).toBe("indexable");
  });
});

describe("etatDuHub / hubsIndexables", () => {
  it("seuil = 2", () => {
    expect(SEUIL_HUB_INDEXABLE).toBe(2);
    expect(etatDuHub(TYPE_APPORTEUR, 1)).toBe("noindex");
    expect(etatDuHub(TYPE_APPORTEUR, 2)).toBe("indexable");
  });

  it("ne rend que les hubs ≥ 2", () => {
    const dev: TypeCollaborateur = {
      ...TYPE_APPORTEUR,
      slug: "developpeur",
      hubSlug: "developpement",
    };
    const r = hubsIndexables(
      [TYPE_APPORTEUR, dev],
      [
        indexable({ slug: "camille-lyon" }),
        indexable({ slug: "thomas-nantes" }),
        indexable({ slug: "lea-paris", category: "developpeur" }),
      ],
    );
    expect(r.map((h) => h.hubSlug)).toEqual(["mise-en-relation"]);
  });
});
