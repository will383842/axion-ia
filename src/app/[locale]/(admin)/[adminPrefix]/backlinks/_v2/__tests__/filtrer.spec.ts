import { describe, expect, it } from "vitest";

import type { SiteBacklinks } from "@/server/backlinks/schema";
import { caseDe, compter, filtrer, lireParametres, paginer } from "../filtrer";

function site(extra: Partial<SiteBacklinks> = {}): SiteBacklinks {
  return {
    cle: "a",
    nom: "Annuaire Exemple",
    url: "https://exemple.fr",
    compte: null,
    famille: "annuaire",
    statut: "pas fait",
    rang: null,
    suivi: null,
    axes: ["marque"],
    typeLien: null,
    limites: null,
    dernier: null,
    prochain: null,
    nb: { publies: 0, programmes: 0, brouillons: 0, attente: 0, aFaire: 0, aProuver: 0 },
    alertes: [],
    contenus: [],
    ...extra,
  };
}

const alerte = (niveau: 1 | 2 | 3) => ({ niveau, texte: "Alerte" });

describe("caseDe", () => {
  it("suit le statut sans alerte", () => {
    expect(caseDe(site({ statut: "fait" }))).toBe("fait");
    expect(caseDe(site({ statut: "en cours" }))).toBe("en-cours");
    expect(caseDe(site({ statut: "pas fait" }))).toBe("pas-fait");
    expect(caseDe(site({ statut: "autre chose" }))).toBe("pas-fait");
  });

  it("une alerte de niveau 1 met un site non suivi à refaire", () => {
    expect(caseDe(site({ statut: "fait", alertes: [alerte(1)] }))).toBe("a-refaire");
    expect(caseDe(site({ statut: "fait", alertes: [alerte(2), alerte(3)] }))).toBe("fait");
  });

  it("un site suivi garde la case de son statut, même avec une alerte de niveau 1", () => {
    const suivi = { suivi: "oui", alertes: [alerte(1)] };
    expect(caseDe(site({ ...suivi, statut: "fait" }))).toBe("fait");
    expect(caseDe(site({ ...suivi, statut: "en cours" }))).toBe("en-cours");
    expect(caseDe(site({ ...suivi, statut: "pas fait" }))).toBe("pas-fait");
  });
});

describe("compter", () => {
  it("compte les quatre cases", () => {
    expect(
      compter([
        site({ statut: "fait" }),
        site({ statut: "fait" }),
        site({ statut: "en cours" }),
        site(),
        site({ alertes: [alerte(1)] }),
      ]),
    ).toEqual({ "a-refaire": 1, "en-cours": 1, fait: 2, "pas-fait": 1 });
  });
});

describe("filtrer", () => {
  const sites = [
    site({ cle: "z", nom: "Zèbre", axes: ["apporteurs"] }),
    site({ cle: "e", nom: "Éditions Exemple", axes: ["dirigeant"], famille: "média" }),
    site({
      cle: "b",
      nom: "Bottin",
      statut: "fait",
      contenus: [
        {
          titre: "Réussir à Lyon",
          type: null,
          etat: "publié",
          date: null,
          datePrevue: null,
          url: null,
          image: null,
          axe: null,
          cite: false,
        },
      ],
    }),
    site({ cle: "u", nom: "Urgent", alertes: [alerte(1)] }),
  ];
  const cles = (l: SiteBacklinks[]) => l.map((s) => s.cle);

  it("trie les alertes de niveau 1 d'abord, puis par nom en français", () => {
    expect(cles(filtrer(sites, {}))).toEqual(["u", "b", "e", "z"]);
  });

  it("filtre par public et par case", () => {
    expect(cles(filtrer(sites, { public: "apporteurs" }))).toEqual(["z"]);
    expect(cles(filtrer(sites, { public: "dirigeant" }))).toEqual(["e"]);
    expect(cles(filtrer(sites, { public: "marque" }))).toEqual(["u", "b"]);
    expect(cles(filtrer(sites, { public: "tous" }))).toHaveLength(4);
    expect(cles(filtrer(sites, { case: "fait" }))).toEqual(["b"]);
  });

  it("cherche sans tenir compte de la casse ni des accents, sur nom, famille et titres", () => {
    expect(cles(filtrer(sites, { q: "EDITIONS" }))).toEqual(["e"]);
    expect(cles(filtrer(sites, { q: "zebre" }))).toEqual(["z"]);
    expect(cles(filtrer(sites, { q: "media" }))).toEqual(["e"]);
    expect(cles(filtrer(sites, { q: "reussir a lyon" }))).toEqual(["b"]);
    expect(cles(filtrer(sites, { q: "introuvable" }))).toEqual([]);
  });
});

describe("paginer", () => {
  const liste = Array.from({ length: 65 }, (_, i) => i);

  it("découpe par 30", () => {
    expect(paginer(liste, 1, 30)).toMatchObject({ page: 1, totalPages: 3 });
    expect(paginer(liste, 3, 30).elements).toEqual([60, 61, 62, 63, 64]);
  });

  it("borne la page demandée", () => {
    expect(paginer(liste, 99, 30).page).toBe(3);
    expect(paginer(liste, 0, 30).page).toBe(1);
    expect(paginer([], 4, 30)).toEqual({ elements: [], page: 1, totalPages: 1 });
  });
});

describe("lireParametres", () => {
  it("garde les valeurs connues", () => {
    expect(lireParametres({ case: "fait", public: "marque", q: " a ", page: "2" })).toEqual({
      case: "fait",
      public: "marque",
      q: "a",
      page: 2,
    });
  });

  it("écarte ou borne le reste", () => {
    const lus = lireParametres({ case: "x", public: "y", q: "a".repeat(300), page: "-3" });
    expect(lus).toEqual({ case: null, public: "tous", q: "a".repeat(100), page: 1 });
    expect(lireParametres({ page: "2.5", q: ["b", "c"] })).toMatchObject({ page: 1, q: "b" });
  });
});
