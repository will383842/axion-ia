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
