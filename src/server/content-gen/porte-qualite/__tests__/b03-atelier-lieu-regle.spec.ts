/**
 * B03 : « atelier » est un lieu de travail quand sa phrase parle de production et qu'aucun signe
 * d'atelier vendu n'y figure. Textes inventés.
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

describe("atelier, lieu de travail : règle par phrase", () => {
  it.each([
    "Un atelier de mécanique générale produit de petites séries.",
    "Votre atelier règle la machine deux fois.",
    "L'atelier usine dix pièces.",
    "Les ateliers sous-estiment le temps de réglage.",
    "Le coût horaire de l'atelier comprend la machine et l'opérateur.",
    "Un atelier de menuiserie découpe les panneaux par lot.",
    "L'atelier de chaudronnerie plie la tôle avant la soudure.",
    "Un atelier d'imprimerie prépare le tirage la veille.",
    "Chaque atelier de couture compte le temps de retouche.",
    "Votre atelier de réparation automobile garde le véhicule deux jours.",
    "L&#39;atelier usine dix pi&egrave;ces.",
    "L&rsquo;atelier <strong>usine</strong> dix pièces.",
  ])("avant le bloc et dedans : %s", (t) => {
    expect(juger(avant(t))).toBe("ok");
    expect(juger(bloc(`${t} ${CALCUL}`))).toBe("ok");
  });

  it("phrase dont le début est coupé par l'étiquette ou une balise", () => {
    expect(
      juger(
        `<!--apport:A--><p><em>${ETIQUETTE}</em> L'atelier usine dix pièces.</p><p>${CALCUL}</p><!--/apport-->`,
      ),
    ).toBe("ok");
  });

  it("dans l'exemple, un prix de pièce n'est pas un prix d'atelier", () => {
    expect(juger(bloc(`Un atelier de mécanique vend ses pièces 100 € HT. ${CALCUL}`))).toBe("ok");
  });

  it("tableau d'hypothèses de calcul", () => {
    const tableau =
      "<p>Hypothèses de calcul : l'atelier usine dix pièces.</p><table><tr><td>Prix de vente</td><td>100 € HT</td></tr><tr><td>Coût</td><td>60 € HT</td></tr></table>";
    expect(juger(tableau)).toBe("ok");
    expect(juger(tableau.replace("100 € HT", "1 990 € HT"))).toBe("echec");
    expect(juger(tableau.replace("usine dix pièces", "coûte 100 € HT par pièce"))).toBe("echec");
  });
});

describe("mot de production et atelier vendu : refusé", () => {
  it.each([
    "Un atelier IA pour vos pièces : 100 € HT.",
    "Atelier de formation sur machine.",
    "L'atelier coûte 100 € HT et couvre le réglage.",
    "Un atelier d'intelligence artificielle sur le temps de cycle.",
    "Un atelier découverte autour de la machine.",
    "Un atelier gratuit sur le réglage machine.",
    "Le tarif de l'atelier comprend la matière.",
    "La durée de l'atelier suit la fabrication d'une pièce.",
    "Au programme de l'atelier, le réglage des machines.",
    "Un atelier usine des pièces avec nous.",
    "Le prix de l'atelier inclut la machine.",
    "Atelier usinage : 100 € HT.",
    "Un atelier réglage machine à 100 € HT.",
    "La machine est montrée pour 100 € HT par atelier.",
    "Une série d'ateliers pour les dirigeants.",
    "Un atelier pour régler vos machines.",
    "Cet atelier montre la machine.",
    "L'atelier « Temps de cycle » passe la pièce au crible.",
    "Un atelier pièces et formation.",
    "Un atelier usine dix pièces et son audit suit.",
    "L'atelier machine : comptez 100 € HT.",
    "Un atelier usinage, 100 € HT la place.",
    "Pour 100 € HT, un atelier usine vos pièces.",
    "Un atelier mécanique d'une matinée.",
    "Un atelier de fabrication de 3 heures.",
    "Un atelier machine ouvert aux dirigeants.",
  ])("avant le bloc et dedans : %s", (t) => {
    expect(juger(avant(t))).toBe("echec");
    expect(juger(bloc(`${t} ${CALCUL}`))).toBe("echec");
  });

  it("un vocabulaire vendu ailleurs dans le texte ferme aussi", () => {
    expect(juger(bloc(`L'atelier usine dix pièces. Places limitées. ${CALCUL}`))).toBe("echec");
  });
});

describe("atelier d'IA : ce n'est pas un lieu de travail", () => {
  it.each([
    "Un atelier machine learning réunit vos équipes.",
    "Un atelier ChatGPT produit des modèles de courriel.",
    "Un atelier de prompts fabrique vos modèles de courriel.",
    "Un atelier Copilot produit vos comptes rendus.",
    "Un atelier deep learning sur vos machines.",
  ])("avant le bloc et dedans : %s", (t) => {
    expect(juger(avant(t))).toBe("echec");
    expect(juger(bloc(`${t} ${CALCUL}`))).toBe("echec");
  });
});

describe("prix de l'atelier après d'autres mots", () => {
  it.each([
    "L'atelier réglage machine coûte 100 € HT.",
    "L'atelier réglage machine, c'est 100 € HT.",
    "Un atelier machine vaut 100 € HT.",
  ])("avant le bloc et dedans : %s", (t) => {
    expect(juger(avant(t))).toBe("echec");
    expect(juger(bloc(`${t} ${CALCUL}`))).toBe("echec");
  });
});

describe("« atelier » dans un attribut de balise : rien n'est retiré", () => {
  it.each([
    'L\'atelier usine dix pièces <a href="/ateliers/ia" title="Atelier IA">voir</a>.',
    'L\'atelier usine dix pièces <img alt="Atelier IA, 100 € HT">',
  ])("dedans : %s", (t) => {
    expect(juger(bloc(`${t} ${CALCUL}`))).toBe("echec");
  });
});

describe("prix à la place ou par personne", () => {
  it.each([
    "Un atelier usine dix pièces, soit 100 € HT la place.",
    "Un atelier usine dix pièces, soit 100 € HT par personne.",
  ])("avant le bloc et dedans : %s", (t) => {
    expect(juger(avant(t))).toBe("echec");
    expect(juger(bloc(`${t} ${CALCUL}`))).toBe("echec");
  });
});
