/**
 * B03 : un nom d'offre ferme l'exception de l'exemple étiqueté, où qu'il soit autour de lui ; les
 * anciens prix 490, 2 450, 2 650 et 3 250 y restent refusés. Textes inventés.
 */
import { describe, expect, it } from "vitest";
import { evaluerB03 } from "../criteres/doctrine";
import type { ContenuPorte } from "../types";

const ETIQUETTE = "Exemple type, non tiré d'un client réel";
const CALCUL = "Hypothèses de calcul : prix de vente 100 € HT ; coût direct 60 € HT.";
const bloc = (texte: string) => `<!--apport:A--><p>${ETIQUETTE}. ${texte}</p><!--/apport-->`;
const EXEMPLE = bloc(CALCUL);
const statut = (corpsHtml: string, titre = "Calculer une marge") =>
  evaluerB03({
    contentType: "blog_article",
    titre,
    metaDescription: null,
    corpsHtml,
    directAnswer: null,
    keyTakeaway: null,
    champsSupplementaires: {},
    auteur: null,
    datePublished: null,
    dateModified: null,
  } as ContenuPorte).statut;

describe("noms d'offre", () => {
  it.each([
    "audit",
    "audits",
    "formation",
    "Formations",
    "coaching",
    "coachings",
    "accompagnement",
    "accompagnements",
    "automatisation",
    "automatisations",
    "mise en place",
    "mises en place",
    "atelier",
    "Ateliers",
    "intervention",
    "interventions",
  ])("« %s » dans le bloc, avant ou après : refusé", (nom) => {
    expect(statut(bloc(`Le ${nom} : 100 € HT.`))).toBe("echec");
    expect(statut(`<h2>Un cas</h2><p>Le ${nom} du mois.</p>${EXEMPLE}`)).toBe("echec");
    expect(statut(`<h2>Un cas</h2>${EXEMPLE}<p>Le ${nom} du mois.</p>`)).toBe("echec");
  });

  it.each([
    [
      "audit et formation chiffrés",
      bloc(
        "Hypothèses de calcul : un audit IA approfondi à 3 500 € HT ; une formation IA à 2 400 € HT.",
      ),
    ],
    ["tarif du coaching", bloc("Tarif du coaching : 450 € HT.")],
    ["mise en place", bloc("Mise en place d'une automatisation : 4 200 € HT.")],
    ["titre de section", `<h2>Combien coûte un audit IA ?</h2><p>Un cas.</p>${EXEMPLE}`],
    [
      "deux paragraphes avant",
      `<h2>Un cas</h2><p>Voici ce que nous facturons.</p><p>Un cas simple.</p><p>Voici.</p>${EXEMPLE}`,
    ],
    ["juste après", `<h2>Un cas</h2>${EXEMPLE}<p>C'est le tarif de notre audit.</p>`],
  ])("%s : refusé", (_nom, html) => expect(statut(html)).toBe("echec"));

  it("titre de l'article quand aucun titre ne précède : refusé", () => {
    expect(statut(EXEMPLE, "Combien coûte un audit IA ?")).toBe("echec");
  });

  it.each([
    ["coût d'une erreur chez un client", bloc("Une erreur de commande coûte 80 € HT au garage.")],
    [
      "calcul entouré de texte sans offre",
      `<h2>Calculer</h2><p>Un boulanger achète sa farine.</p>${EXEMPLE}<p>Il compare ensuite.</p>`,
    ],
    [
      "mot voisin qui n'est pas une offre",
      `<h2>Un cas</h2><p>Une information sur la transformation.</p>${EXEMPLE}`,
    ],
    [
      "offre nommée dans la section suivante",
      `<h2>Un cas</h2>${EXEMPLE}<h2>Nos formations</h2><p>Une formation.</p>`,
    ],
  ])("exemple légitime accepté : %s", (_nom, html) => expect(statut(html)).toBe("ok"));
});

describe("anciens prix retirés", () => {
  it.each(["490 €", "490 euros", "2 450 €", "2450 €", "2 650 €", "2650 €", "3 250 €", "3250 €"])(
    "%s dans un exemple : refusé",
    (montant) => {
      expect(statut(bloc(`Prix de vente : ${montant} HT.`))).toBe("echec");
    },
  );
});
