/**
 * Listes de cas : deux cas voisins jamais côte à côte, filtres, pagination, adresses de liste, carte.
 */
import { describe, expect, it } from "vitest";

import { tousLesCas } from "../chargeur";
import {
  FACETTES_GAIN,
  FACETTES_TAILLE,
  FAMILLES_FONCTION,
  FAMILLES_SECTEUR,
  fonctionsDuCas,
  secteursDuCas,
  taillesDuCas,
} from "../facettes";
import {
  CAS_PAR_PAGE,
  adresseListe,
  aucunVoisinCoteACote,
  filtrer,
  lireSegments,
  ordonnerSansVoisins,
  paginer,
  sontVoisins,
  versCarte,
} from "../liste";
import { VAGUES } from "../vagues-config";

const catalogue = tousLesCas();
const parId = new Map(catalogue.map((c) => [c.id, c]));
const f = (id: string, voisins: string[] = []) => ({ id, cas_voisins: voisins });

describe("deux cas voisins ne sont jamais côte à côte", () => {
  it("la relation est symétrique", () => {
    expect(sontVoisins(f("A", ["B"]), f("B"))).toBe(true);
    expect(sontVoisins(f("B"), f("A", ["B"]))).toBe(true);
    expect(sontVoisins(f("A"), f("C"))).toBe(false);
  });

  it("range sans rien perdre quand un rangement existe", () => {
    const rang = ordonnerSansVoisins([f("A", ["B"]), f("B"), f("C"), f("D", ["C"])]);
    expect(
      rang
        .filter(Boolean)
        .map((x) => x!.id)
        .sort(),
    ).toEqual(["A", "B", "C", "D"]);
    expect(rang).not.toContain(null);
    expect(aucunVoisinCoteACote(rang)).toBe(true);
  });

  it("pose un intercalaire quand aucun rangement n'existe", () => {
    const rang = ordonnerSansVoisins([f("A", ["B"]), f("B")]);
    expect(rang.map((x) => x?.id ?? null)).toEqual(["A", null, "B"]);
    const trio = ordonnerSansVoisins([f("A", ["B", "C"]), f("B", ["C"]), f("C")]);
    expect(aucunVoisinCoteACote(trio)).toBe(true);
    expect(trio.filter(Boolean)).toHaveLength(3);
  });

  it("le détecteur voit deux voisins côte à côte", () => {
    expect(aucunVoisinCoteACote([f("A", ["B"]), f("B")])).toBe(false);
  });

  it("tient sur le catalogue entier, sur chaque lot et sur chaque vue filtrée d'une facette", () => {
    const listes = [
      [...catalogue],
      ...[...new Set(catalogue.map((c) => c.lot))].map((lot) =>
        catalogue.filter((c) => c.lot === lot),
      ),
      ...FACETTES_GAIN.map((g) => filtrer(catalogue, { gain: g.cle })),
      ...FAMILLES_SECTEUR.map((s) => filtrer(catalogue, { secteur: s.cle })),
      ...FAMILLES_FONCTION.map((x) => filtrer(catalogue, { fonction: x.cle })),
      ...FACETTES_TAILLE.map((t) => filtrer(catalogue, { taille: t.cle })),
    ];
    for (const liste of listes) {
      const rang = ordonnerSansVoisins(liste);
      expect(aucunVoisinCoteACote(rang)).toBe(true);
      expect(rang.filter(Boolean)).toHaveLength(liste.length);
    }
  });

  it("tient pour chaque cas et ses voisins directs (le pire groupe)", () => {
    for (const c of catalogue) {
      const groupe = [c, ...c.cas_voisins.map((id) => parId.get(id)!)];
      const rang = ordonnerSansVoisins(groupe);
      expect(aucunVoisinCoteACote(rang), c.id).toBe(true);
      expect(rang.filter(Boolean), c.id).toHaveLength(groupe.length);
    }
  });

  it("tient sur les 40 cas des deux premières vagues, page par page", () => {
    const vague = VAGUES.flatMap((v) => [...v.cas]).map((id) => parId.get(id)!);
    const rang = ordonnerSansVoisins(vague);
    for (let p = 1; p <= Math.ceil(rang.length / CAS_PAR_PAGE); p++)
      expect(aucunVoisinCoteACote(paginer(rang, p)!.elements)).toBe(true);
  });
});

describe("facettes", () => {
  it("chaque cas a au moins un secteur, une fonction et une taille", () => {
    for (const c of catalogue) {
      expect(secteursDuCas(c).length, c.id).toBeGreaterThan(0);
      expect(fonctionsDuCas(c).length, c.id).toBeGreaterThan(0);
      expect(taillesDuCas(c).length, c.id).toBeGreaterThan(0);
    }
  });

  it("chaque famille de secteurs et de fonctions porte des cas", () => {
    for (const s of FAMILLES_SECTEUR)
      expect(filtrer(catalogue, { secteur: s.cle }).length, s.cle).toBeGreaterThan(20);
    for (const x of FAMILLES_FONCTION)
      expect(filtrer(catalogue, { fonction: x.cle }).length, x.cle).toBeGreaterThan(5);
  });

  it("les adresses des facettes sont uniques et sans majuscule ni accent", () => {
    for (const liste of [FACETTES_GAIN, FAMILLES_SECTEUR, FAMILLES_FONCTION, FACETTES_TAILLE]) {
      const urls = liste.map((x) => x.url);
      expect(new Set(urls).size).toBe(urls.length);
      for (const u of urls) expect(u).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it("les filtres se combinent", () => {
    const vue = filtrer(catalogue, { gain: "marges", taille: "2_a_10" });
    expect(vue.length).toBeGreaterThan(0);
    for (const c of vue) {
      expect(c.gain_principal).toBe("marges");
      expect(taillesDuCas(c)).toContain("2_a_10");
    }
  });
});

describe("pagination et adresses de liste", () => {
  it("découpe en pages et refuse une page hors bornes", () => {
    const liste = Array.from({ length: 25 }, (_, i) => i);
    expect(paginer(liste, 1)?.elements).toHaveLength(12);
    expect(paginer(liste, 3)?.elements).toEqual([24]);
    expect(paginer(liste, 3)?.pages).toBe(3);
    expect(paginer(liste, 4)).toBeNull();
    expect(paginer(liste, 0)).toBeNull();
    expect(paginer([], 1)?.pages).toBe(1);
  });

  it("une vue = une seule adresse, relue à l'identique", () => {
    expect(adresseListe({})).toBe("/cas-concrets");
    expect(adresseListe({}, 2)).toBe("/cas-concrets/liste/page-2");
    const vue = {
      gain: "marges",
      secteur: "batiment",
      fonction: "ventes",
      taille: "2_a_10",
    } as const;
    const adresse = adresseListe(vue, 3);
    expect(adresse).toBe(
      "/cas-concrets/liste/gain-marges/secteur-batiment-et-travaux/fonction-ventes/taille-2-a-10/page-3",
    );
    expect(lireSegments(adresse.replace("/cas-concrets/liste/", "").split("/"))).toEqual({
      filtres: vue,
      page: 3,
    });
  });

  it("refuse toute adresse qui n'est pas la forme canonique", () => {
    for (const segments of [
      [],
      ["page-1"],
      ["page-0"],
      ["page-deux"],
      ["gain-inconnu"],
      ["secteur-batiment-et-travaux", "gain-marges"],
      ["gain-marges", "gain-marges"],
      ["page-2", "gain-marges"],
      ["marges"],
      ["tri-date"],
    ])
      expect(lireSegments(segments), segments.join("/")).toBeNull();
  });
});

describe("carte de liste", () => {
  it("ne porte que les champs de la carte, jamais la fiche entière", () => {
    const carte = versCarte(catalogue[0]!);
    expect(Object.keys(carte).sort()).toEqual(
      ["decor", "gain", "nomGain", "resume", "scene", "slug", "titre"].sort(),
    );
    expect(JSON.stringify(carte).length).toBeLessThan(700);
  });
});
