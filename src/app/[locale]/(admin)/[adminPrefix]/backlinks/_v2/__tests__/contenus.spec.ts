import { describe, expect, it } from "vitest";

import type { ContenuBacklinks, SiteBacklinks } from "@/server/backlinks/schema";
import { contenusDe, genreDe, possibleDe, resteAMettre } from "../contenus";

const contenu = (type: string, etat: string, titre = type): ContenuBacklinks => ({
  titre,
  type,
  etat,
  date: null,
  datePrevue: null,
  url: null,
  image: null,
  axe: null,
  cite: false,
});

function site(contenus: ContenuBacklinks[], accepte?: SiteBacklinks["accepte"]): SiteBacklinks {
  return {
    cle: "a",
    nom: "Annuaire Exemple",
    url: "https://exemple.fr",
    compte: null,
    famille: "annuaire",
    statut: "fait",
    rang: null,
    suivi: null,
    axes: [],
    typeLien: null,
    limites: null,
    dernier: null,
    prochain: null,
    nb: { publies: 0, programmes: 0, brouillons: 0, attente: 0, aFaire: 0, aProuver: 0 },
    alertes: [],
    contenus,
    ...(accepte ? { accepte } : {}),
  };
}

describe("genreDe", () => {
  it.each([
    ["article", "articles"],
    ["actualité (extrait d'article)", "articles"],
    ["lettre", "articles"],
    ["post", "articles"],
    ["blog (présentation)", "articles"],
    ["références presse", "articles"],
    ["annonce produit", "produits"],
    ["Services", "produits"],
    ["fiche annuaire", null],
    ["annonce apporteurs", null],
    ["profil", null],
    [null, null],
  ])("%s → %s", (type, genre) => {
    expect(genreDe(type)).toBe(genre);
  });
});

describe("contenusDe", () => {
  it("garde les en ligne puis les programmés, jamais un brouillon", () => {
    const s = site([
      contenu("article", "programmé", "p"),
      contenu("article", "brouillon", "b"),
      contenu("article", "à faire", "f"),
      contenu("article", "publié", "e"),
      contenu("produit", "publié", "x"),
    ]);
    expect(contenusDe(s, "articles").map((c) => c.titre)).toEqual(["e", "p"]);
    expect(contenusDe(s, "produits").map((c) => c.titre)).toEqual(["x"]);
  });
});

describe("possibleDe et resteAMettre", () => {
  it("dit « à vérifier » quand on ne sait pas", () => {
    expect(possibleDe(site([]), "articles")).toBe("a-verifier");
    expect(resteAMettre(site([]), "articles")).toBe(false);
  });

  it("un article en ligne prouve que c'est possible, un programmé non", () => {
    expect(possibleDe(site([contenu("article", "publié")]), "articles")).toBe("oui");
    expect(possibleDe(site([contenu("article", "programmé")]), "articles")).toBe("a-verifier");
  });

  it("garde une réponse déjà donnée", () => {
    const s = site([contenu("article", "publié")], { articles: "payant", produits: "oui" });
    expect(possibleDe(s, "articles")).toBe("payant");
    expect(resteAMettre(s, "articles")).toBe(false);
    expect(resteAMettre(s, "produits")).toBe(true);
  });
});
