import { describe, expect, it } from "vitest";

import type { SiteBacklinks } from "@/server/backlinks/schema";
import { CASES, caseDe, compter, filtrer, lireParametres, paginer, retenir } from "../filtrer";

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
    expect(caseDe(site({ statut: "pas fait" }))).toBe("idee");
    expect(caseDe(site({ statut: "autre chose" }))).toBe("idee");
  });

  it("une alerte de niveau 1 met un site non suivi à refaire", () => {
    expect(caseDe(site({ statut: "fait", alertes: [alerte(1)] }))).toBe("a-refaire");
    expect(caseDe(site({ statut: "en cours", alertes: [alerte(1)] }))).toBe("a-refaire");
    expect(caseDe(site({ alertes: [alerte(1)] }))).toBe("a-refaire");
    expect(caseDe(site({ statut: "fait", alertes: [alerte(2), alerte(3)] }))).toBe("fait");
  });

  it("un site terminé reste fait, même suivi ou écarté", () => {
    expect(caseDe(site({ statut: "fait", suivi: "oui", alertes: [alerte(1)] }))).toBe("fait");
    expect(caseDe(site({ statut: "fait", rang: "ecarte" }))).toBe("fait");
  });

  it("un site écarté ou suivi est mis de côté, même en cours", () => {
    expect(caseDe(site({ statut: "en cours", suivi: "oui" }))).toBe("mis-de-cote");
    expect(caseDe(site({ statut: "en cours", rang: "ecarte" }))).toBe("mis-de-cote");
    expect(caseDe(site({ suivi: "oui", alertes: [alerte(1)] }))).toBe("mis-de-cote");
    expect(caseDe(site({ rang: "ecarte", alertes: [alerte(1)] }))).toBe("mis-de-cote");
  });
});

const tousLesCas = [
  site({ statut: "fait" }),
  site({ statut: "fait" }),
  site({ statut: "en cours" }),
  site(),
  site({ alertes: [alerte(1)] }),
  site({ rang: "ecarte" }),
  site({ statut: "en cours", suivi: "oui" }),
];

describe("compter", () => {
  it("compte les cinq cases, dans leur ordre, sans perdre un site", () => {
    const nombres = compter(tousLesCas);
    expect(CASES).toEqual(["fait", "en-cours", "a-refaire", "idee", "mis-de-cote"]);
    expect(nombres).toEqual({
      fait: 2,
      "en-cours": 1,
      "a-refaire": 1,
      idee: 1,
      "mis-de-cote": 2,
    });
    expect(Object.values(nombres).reduce((a, b) => a + b)).toBe(tousLesCas.length);
  });
});

describe("filtrer", () => {
  const sites = [
    site({ cle: "z", nom: "Zèbre", statut: "en cours", axes: ["apporteurs"] }),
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
    site({ cle: "m", nom: "Mis Exemple", rang: "ecarte" }),
  ];
  const cles = (l: SiteBacklinks[]) => l.map((s) => s.cle);

  it("sans case ni recherche : ni idées ni mis de côté, à refaire puis en cours puis fait", () => {
    expect(cles(filtrer(sites, {}))).toEqual(["u", "z", "b"]);
  });

  it("une recherche sans case cherche partout, idées et mis de côté compris", () => {
    expect(cles(filtrer(sites, { q: "exemple" }))).toEqual(["e", "m"]);
  });

  it("filtre par public et par case", () => {
    expect(cles(filtrer(sites, { public: "apporteurs" }))).toEqual(["z"]);
    expect(cles(filtrer(sites, { case: "idee", public: "dirigeant" }))).toEqual(["e"]);
    expect(cles(filtrer(sites, { case: "fait" }))).toEqual(["b"]);
    expect(cles(filtrer(sites, { case: "mis-de-cote" }))).toEqual(["m"]);
    expect(cles(retenir(sites, { public: "tous" }))).toHaveLength(5);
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
      contenu: "tous",
      q: "a",
      page: 2,
    });
  });

  it("lit l'ancien lien « pas-fait » comme les idées", () => {
    expect(lireParametres({ case: "pas-fait" }).case).toBe("idee");
  });

  it("écarte ou borne le reste", () => {
    const lus = lireParametres({ case: "x", public: "y", q: "a".repeat(300), page: "-3" });
    expect(lus).toEqual({
      case: null,
      public: "tous",
      contenu: "tous",
      q: "a".repeat(100),
      page: 1,
    });
    expect(lireParametres({ page: "2.5", q: ["b", "c"] })).toMatchObject({ page: 1, q: "b" });
  });
});

describe("filtre des articles et des produits", () => {
  const sites = [
    site({ cle: "a", accepte: { articles: "oui", produits: "non" } }),
    site({ cle: "b", accepte: { articles: "payant", produits: "oui" } }),
    site({ cle: "c" }),
  ];
  const cles = (contenu: "tous" | "articles" | "produits" | "a-mettre") =>
    retenir(sites, { contenu }).map((s) => s.cle);

  it("retient ce qui est possible sans payer", () => {
    expect(cles("tous")).toHaveLength(3);
    expect(cles("articles")).toEqual(["a"]);
    expect(cles("produits")).toEqual(["b"]);
    expect(cles("a-mettre")).toEqual(["a", "b"]);
  });

  it("lit le filtre dans l'adresse, et ignore une valeur inconnue", () => {
    expect(lireParametres({ contenu: "a-mettre" }).contenu).toBe("a-mettre");
    expect(lireParametres({ contenu: "x" }).contenu).toBe("tous");
  });
});
