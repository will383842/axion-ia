/**
 * B03 : « atelier », lieu de travail du lecteur (usinage, menuiserie, mécanique), ne ferme pas
 * l'exception de l'exemple étiqueté ; l'atelier vendu la ferme toujours. Textes inventés.
 */
import { describe, expect, it } from "vitest";
import { evaluerB03 } from "../criteres/doctrine";
import type { ContenuPorte } from "../types";

const ETIQUETTE = "Exemple type, non tiré d'un client réel.";
const CALCUL = "Hypothèses : prix de vente 100 € HT, coût 60 € HT.";
const bloc = (texte: string) => `<!--apport:A--><p>${ETIQUETTE} ${texte}</p><!--/apport-->`;
const EXEMPLE = bloc(CALCUL);
const avant = (t: string) => `<h2>Chiffrer une série</h2><p>${t}</p>${EXEMPLE}`;
const juger = (corpsHtml: string) =>
  evaluerB03({
    contentType: "blog_article",
    titre: "Chiffrer une pièce usinée",
    metaDescription: null,
    corpsHtml,
    directAnswer: null,
    keyTakeaway: null,
    champsSupplementaires: {},
    auteur: null,
    datePublished: null,
    dateModified: null,
  } as ContenuPorte).statut;

const LIEU = [
  "Un atelier chiffre une pièce au prix unitaire.",
  "Beaucoup d'ateliers chiffrent au temps de cycle.",
  "Dans les ateliers, le temps de réglage est souvent sous-estimé.",
  "Chaque atelier fixe le sien.",
];

describe("atelier, lieu de travail : l'exemple reste admis", () => {
  it.each(LIEU)("avant le bloc : %s", (t) => expect(juger(avant(t))).toBe("ok"));

  it("dans le bloc", () => expect(juger(bloc(`${LIEU[0]} ${CALCUL}`))).toBe("ok"));

  it.each([
    ["après le bloc, avec montant", `${EXEMPLE}<p>${LIEU[0]} Il vaut 70 €.</p>`],
    ["apostrophe typographique", avant("Beaucoup d’ateliers chiffrent au temps de cycle.")],
    ["en entité", bloc(`Beaucoup d&rsquo;ateliers chiffrent ainsi. ${CALCUL}`)],
  ])("%s", (_nom, html) => expect(juger(html)).toBe("ok"));
});

describe("restent refusés", () => {
  it.each([
    "Le atelier : 100 € HT.",
    "Le atelier du mois.",
    "Voici notre atelier.",
    "Un atelier IA.",
    "Un atelier de formation.",
    "Un atelier découverte.",
    "Ces ateliers.",
    "Rendez-vous aux ateliers.",
    "Un atelier et la formation.",
    "Un atelier vendu 100 € HT.",
    "Un atelier réservé en avance.",
    "Un atelier animé sur site.",
    "Chaque atelier est facturé au participant.",
    "Beaucoup d'ateliers IA chiffrent au temps de cycle.",
    "Dans les ateliers IA, le réglage se calcule.",
    "Dans les ateliers, chaque participant paie sa place.",
    "Dans les ateliers, la formation dure peu.",
    "Chaque atelier fixe une date de réservation.",
    "Chaque atelier fixe son prix par participant.",
    "Un atelier chiffre une pièce avec notre aide.",
    "Un atelier chiffre une pièce pendant la séance animée.",
    "Réservez : un atelier chiffre une pièce en direct.",
    "Inscrivez-vous dans les ateliers, places limitées.",
    "Un atelier chiffre une pièce. Puis le atelier : 100 € HT.",
  ])("avant le bloc et dedans : %s", (t) => {
    expect(juger(avant(t))).toBe("echec");
    expect(juger(bloc(`${t} ${CALCUL}`))).toBe("echec");
  });

  it("un tarif de la maison reste signalé", () => {
    expect(juger(bloc(`${LIEU[0]} Forfait : 1 990 € HT.`))).toBe("echec");
  });
});
