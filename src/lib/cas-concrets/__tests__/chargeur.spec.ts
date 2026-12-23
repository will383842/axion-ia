/**
 * Chargeur du catalogue des cas concrets : types stricts, validation au chargement.
 * Le test ÉCHOUE si un cas n'a pas d'adresse unique, de titre ou de gain principal.
 */
import { describe, expect, it } from "vitest";

import {
  CatalogueInvalideError,
  casParId,
  casParSlug,
  tousLesCas,
  toutesLesRedirections,
  validerCatalogue,
  validerRedirections,
} from "../chargeur";
import { GAINS } from "../types";

const cas = tousLesCas();
const modele = { ...cas[0]! };

const defautsDe = (brut: unknown): ReadonlyArray<string> => {
  try {
    validerCatalogue(brut);
  } catch (e) {
    if (e instanceof CatalogueInvalideError) return e.defauts;
    throw e;
  }
  return [];
};

describe("catalogue des cas concrets", () => {
  it("porte les 621 cas et les 111 renvois de la source", () => {
    expect(cas).toHaveLength(621);
    expect(toutesLesRedirections()).toHaveLength(111);
  });

  it("chaque cas a une adresse unique, un titre et un gain principal", () => {
    expect(new Set(cas.map((c) => c.slug)).size).toBe(cas.length);
    expect(new Set(cas.map((c) => c.id)).size).toBe(cas.length);
    for (const c of cas) {
      expect(c.titre.trim().length, c.id).toBeGreaterThan(0);
      expect(GAINS, c.id).toContain(c.gain_principal);
      expect(c.slug, c.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it("aucune adresse de cas ne prend un segment réservé de la route", () => {
    const reserves = ["liste", "secteur", "feed.xml", "page"];
    for (const c of cas) expect(reserves, c.id).not.toContain(c.slug);
  });

  it("chaque cas voisin existe et un cas ne se cite pas lui-même", () => {
    for (const c of cas)
      for (const v of c.cas_voisins) {
        expect(casParId(v), `${c.id} → ${v}`).not.toBeNull();
        expect(v).not.toBe(c.id);
      }
  });

  it("retrouve un cas par son adresse et par son identifiant", () => {
    expect(casParSlug(modele.slug)?.id).toBe(modele.id);
    expect(casParId(modele.id)?.slug).toBe(modele.slug);
    expect(casParSlug("adresse-qui-n-existe-pas")).toBeNull();
  });
});

describe("validation au chargement", () => {
  it("refuse un cas sans titre", () => {
    expect(defautsDe([{ ...modele, titre: "  " }]).join("\n")).toMatch(/titre/);
  });

  it("refuse un cas sans gain principal, ou avec un gain inconnu", () => {
    const { gain_principal: _retire, ...sansGain } = modele;
    expect(defautsDe([sansGain]).join("\n")).toMatch(/gain_principal/);
    expect(defautsDe([{ ...modele, gain_principal: "temps_gagne" }]).join("\n")).toMatch(
      /gain_principal/,
    );
  });

  it("refuse un cas sans adresse, ou deux cas à la même adresse", () => {
    const { slug: _retire, ...sansSlug } = modele;
    expect(defautsDe([sansSlug]).join("\n")).toMatch(/slug/);
    const double = { ...modele, id: "ZZ-99", cas_voisins: [] };
    expect(defautsDe([{ ...modele, cas_voisins: [] }, double]).join("\n")).toMatch(/déjà prise/);
  });

  it("refuse un identifiant en double, un champ inconnu, un voisin absent", () => {
    const seul = { ...modele, cas_voisins: [] };
    expect(defautsDe([seul, { ...seul, slug: "autre-adresse" }]).join("\n")).toMatch(/en double/);
    expect(defautsDe([{ ...seul, champ_en_trop: 1 }]).length).toBeGreaterThan(0);
    expect(defautsDe([{ ...seul, cas_voisins: ["ZZ-98"] }]).join("\n")).toMatch(/voisin inconnu/);
  });

  it("refuse un catalogue qui n'est pas un tableau", () => {
    expect(() => validerCatalogue({})).toThrow(CatalogueInvalideError);
  });

  it("refuse un renvoi vers un cas d'accueil inconnu, ou dont l'ancien identifiant est un cas en vie", () => {
    const ligne = { ancien: "ZZ-01", accueil: "ZZ-02", raison: "doublon", lot: "lot" };
    expect(() => validerRedirections([ligne], cas)).toThrow(/accueil inconnu/);
    expect(() =>
      validerRedirections([{ ...ligne, ancien: modele.id, accueil: null }], cas),
    ).toThrow(/est un cas du catalogue/);
    expect(validerRedirections([{ ...ligne, accueil: modele.id }], cas)).toHaveLength(1);
  });
});
