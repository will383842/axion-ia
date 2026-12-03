// @vitest-environment node
/**
 * G9-4 — logique pure du hub `/galerie` : query string propre, filtres
 * inconnus, titres sans marque en double, vues éditoriales.
 */
import { describe, expect, it } from "vitest";
import {
  activeFreeFilters,
  buildHubDescription,
  buildHubH1,
  buildHubTitle,
  buildQueryString,
  contenuEditorial,
  hasUnknownFilter,
  isBareHub,
} from "../filtres";

describe("G9-4 — buildQueryString", () => {
  it("supprime utm_*, fbclid et gclid", () => {
    const sale = {
      module: "audits",
      utm_source: "x",
      utm_medium: "y",
      fbclid: "abc",
      gclid: "def",
    } as unknown as Parameters<typeof buildQueryString>[0];
    expect(buildQueryString(sale)).toBe("?module=audits");
  });

  it("ordre stable quel que soit l'ordre d'entrée", () => {
    const a = buildQueryString({ targetCity: "lyon", module: "audits" }, 3);
    const b = buildQueryString({ module: "audits", targetCity: "lyon" }, 3);
    expect(a).toBe("?module=audits&targetCity=lyon&page=3");
    expect(b).toBe(a);
  });

  it("page 1 omise, hub nu = chaîne vide", () => {
    expect(buildQueryString({}, 1)).toBe("");
    expect(buildQueryString({ page: "5" })).toBe("");
  });
});

describe("G9-4 — validation des filtres", () => {
  it("module inconnu → inconnu ; modules réels (dont ville) acceptés", () => {
    expect(hasUnknownFilter({ module: "foo" })).toBe(true);
    for (const m of ["audits", "implementations", "interventions", "un-a-un", "ville"]) {
      expect(hasUnknownFilter({ module: m })).toBe(false);
    }
  });

  it("une ville réelle (slug) n'est jamais jugée inconnue sans la base", () => {
    expect(hasUnknownFilter({ targetCity: "saint-etienne" })).toBe(false);
  });

  it("valeur mal formée → inconnue", () => {
    expect(hasUnknownFilter({ targetCity: "../zz" })).toBe(true);
    expect(hasUnknownFilter({ targetCity: "" })).toBe(true);
  });

  it("filtres libres actifs listés pour le contrôle en base", () => {
    expect(activeFreeFilters({ module: "audits", targetCity: "lyon" })).toEqual([
      { key: "targetCity", value: "lyon" },
    ]);
  });
});

describe("G9-4 — titres, descriptions, H1", () => {
  it("une seule occurrence de « Axion-IA » dans le titre", () => {
    for (const f of [{}, { module: "audits" }, { module: "audits", targetCity: "lyon" }]) {
      const t = buildHubTitle(f, 1, "fr");
      expect(t.match(/Axion-IA/g)).toHaveLength(1);
      expect(t).not.toMatch(/générée? par IA/i);
    }
  });

  it("« — page N » dès la page 2, jamais en page 1", () => {
    expect(buildHubTitle({}, 1, "fr")).not.toContain("page");
    expect(buildHubTitle({}, 2, "fr")).toContain("— page 2");
    expect(buildHubDescription({}, 2, "fr")).toContain("— page 2");
    expect(buildHubH1({}, 2, "fr")).toContain("— page 2");
  });

  it("description différente par module", () => {
    const a = buildHubDescription({ module: "audits" }, 1, "fr");
    const b = buildHubDescription({ module: "implementations" }, 1, "fr");
    expect(a).not.toBe(b);
    expect(a).not.toBe(buildHubDescription({}, 1, "fr"));
  });
});

describe("G9-11 — vues qui portent introduction et FAQ", () => {
  it("page 1 du hub et des rubriques seulement, en français", () => {
    expect(contenuEditorial({}, 1, "fr")).not.toBeNull();
    expect(contenuEditorial({ module: "audits" }, 1, "fr")).not.toBeNull();
    expect(contenuEditorial({}, 2, "fr")).toBeNull();
    expect(contenuEditorial({ module: "audits", targetCity: "lyon" }, 1, "fr")).toBeNull();
    expect(contenuEditorial({ targetCity: "lyon" }, 1, "fr")).toBeNull();
    expect(contenuEditorial({}, 1, "en")).toBeNull();
  });

  it("isBareHub inchangé", () => {
    expect(isBareHub({}, 1)).toBe(true);
    expect(isBareHub({}, 2)).toBe(false);
    expect(isBareHub({ module: "audits" }, 1)).toBe(false);
  });
});
