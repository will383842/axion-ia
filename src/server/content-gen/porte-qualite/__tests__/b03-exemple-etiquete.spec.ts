/**
 * B03 : « HT » ou « TTC » seul ne fait pas d'un calcul d'exemple étiqueté une offre maison.
 * Exception bornée au bloc <!--apport:A--> étiqueté. Textes inventés.
 */
import { describe, expect, it } from "vitest";
import { evaluerB03 } from "../criteres/doctrine";
import type { ContenuPorte } from "../types";

const ETIQUETTE = "Exemple type, non tiré d'un client réel";
const CALCUL =
  "Hypothèses de calcul : prix de vente 100 € HT ; coût direct 60 € HT ; marge 40 € HT.";
const bloc = (texte: string) => `<!--apport:A--><p>${texte}</p><!--/apport-->`;
const statut = (corpsHtml: string) =>
  evaluerB03({
    contentType: "blog_article",
    titre: "Calculer une marge",
    metaDescription: null,
    corpsHtml,
    directAnswer: null,
    keyTakeaway: null,
    champsSupplementaires: {},
    auteur: null,
    datePublished: null,
    dateModified: null,
  } as ContenuPorte).statut;

describe("B03 : exemple de calcul étiqueté", () => {
  it.each([
    bloc(`${ETIQUETTE}. ${CALCUL}`),
    bloc(`Exemple type, non tiré d’un client réel. ${CALCUL}`),
    `<p>Un texte.</p><!--apport:A--><p><em>${ETIQUETTE}.</em></p><p>${CALCUL}</p><!--/apport--><p>Suite.</p>`,
  ])("passe : %s", (html) => expect(statut(html)).toBe("ok"));

  it.each([
    ["sans étiquette", bloc(CALCUL)],
    ["sans marqueur", `<p>${ETIQUETTE}. ${CALCUL}</p>`],
    ["étiquette dans un commentaire", bloc(`<!-- ${ETIQUETTE} -->${CALCUL}`)],
    ["offre dans le bloc", bloc(`${ETIQUETTE}. Notre formation à 100 € HT. ${CALCUL}`)],
    ["« nous » ailleurs dans le bloc", bloc(`${ETIQUETTE}. ${CALCUL} Nous le montrons.`)],
    ["marque coupée par une balise", bloc(`${ETIQUETTE}. ${CALCUL} Axi<span></span>on.`)],
    [
      "faux prix d'offre à côté",
      `${bloc(`${ETIQUETTE}. ${CALCUL}`)}<p>La formation coûte 100 € HT.</p>`,
    ],
    [
      "phrase à cheval sur le bloc",
      `<p>La formation à <!--apport:A-->100 € HT, ${ETIQUETTE}<!--/apport-->.</p>`,
    ],
    ["marqueur jamais fermé", `<!--apport:A--><p>${ETIQUETTE}. ${CALCUL}</p>`],
    ["marqueur d'un autre type", `<!--apport:B--><p>${ETIQUETTE}. ${CALCUL}</p><!--/apport-->`],
  ])("échoue : %s", (_nom, html) => expect(statut(html)).toBe("echec"));
});

const juger = (corpsHtml: string, titre = "Calculer une marge") =>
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
  } as ContenuPorte);

const EXEMPLE = bloc(`${ETIQUETTE}. ${CALCUL}`);
const avecPrix = (montant: string) => bloc(`${ETIQUETTE}. Prix de vente : ${montant} HT.`);

describe("borne 2 : titres de section et phrase d'introduction", () => {
  it.each([
    ["titre de section", `<h2>Notre méthode</h2><p>Un texte.</p><p>Autre.</p>${EXEMPLE}`],
    ["titre parent", `<h2>Nos offres</h2><h3>Un cas</h3><p>Un texte.</p>${EXEMPLE}`],
    ["phrase d'introduction", `<h2>Un cas</h2><p>Voici ce que nous proposons.</p>${EXEMPLE}`],
    ["item d'introduction", `<ul><li>Chez Axion :</li></ul><p> </p>${EXEMPLE}`],
    ["mot coupé par une balise", `<h2>Un cas</h2><p>Chez Axi<wbr>on :</p>${EXEMPLE}`],
    ["mot écrit avec une entité", `<h2>La Journ&eacute;e IA</h2>${EXEMPLE}`],
    ["entité inconnue dans l'introduction", `<p>Un cas &inconnue; :</p>${EXEMPLE}`],
    ["titre jamais fermé", `<h2>Un cas${EXEMPLE}`],
  ])("échoue : %s", (_nom, html) => expect(juger(html).statut).toBe("echec"));

  it("prend le titre de l'article quand aucun titre ne précède", () => {
    expect(juger(EXEMPLE, "Notre méthode de marge").statut).toBe("echec");
  });

  it("ignore un titre voisin d'un niveau qui n'est pas parent", () => {
    const html = `<h2>Nos offres</h2><p>Un texte.</p><h2>Un cas</h2><p>Voici.</p>${EXEMPLE}`;
    expect(juger(html).statut).toBe("ok");
  });
});

describe("borne 3 : aucun tarif actuel ou ancien", () => {
  it.each([
    ["prix masqué", "990 €"],
    ["sous-palier", "2 900 €"],
    ["ancien prix", "1 990 €"],
    ["tarif actuel 1 200", "1 200 €"],
    ["sans séparateur", "1990 €"],
    ["insécable", "1&nbsp;990 €"],
    ["fine insécable", "1\u202f990 €"],
    ["point", "1.990 €"],
    ["décimales", "1 990,00 €"],
    ["k et mot euros", "2 k euros"],
    ["k€", "2 k€"],
    ["mot euros", "1990 euros"],
    ["fourchette", "1 990 à 7 000 €"],
  ])("échoue : %s", (_nom, montant) => expect(juger(avecPrix(montant)).statut).toBe("echec"));

  it.each([
    ["prix affiché au public", "1 490 €"],
    ["montant banal retiré", "8 000 €"],
    ["prix de vente ordinaire", "100 euros"],
  ])("passe : %s", (_nom, montant) => expect(juger(avecPrix(montant)).statut).toBe("ok"));
});

describe("borne 4 : montant par montant", () => {
  it("ne signale que le montant fautif de la phrase", () => {
    const r = juger(bloc(`${ETIQUETTE}. Prix de vente 100 € HT et forfait 1 990 € HT.`));
    expect(r.preuves).toEqual(["1 990 €"]);
  });

  it("contrôle toujours un prix hors du bloc", () => {
    const r = juger(`${EXEMPLE}<p>La prestation coûte 70 € HT.</p>`);
    expect(r.preuves).toEqual(["70 €"]);
  });
});

describe("borne 5 : au moindre doute, pas d'exception", () => {
  it.each(["1'200 €", "€ 100", "mille euros", "1&inconnue;200 €"])("échoue : %s", (montant) => {
    const html = bloc(`${ETIQUETTE}. Prix : ${montant} HT ; coût 60 € HT.`);
    expect(juger(html).statut).toBe("echec");
  });
});

describe("borne 1 : bloc bien ouvert et bien fermé", () => {
  it("échoue : blocs imbriqués", () => {
    expect(juger(`<!--apport:A--><p>Un texte.</p>${EXEMPLE}`).statut).toBe("echec");
  });
});
