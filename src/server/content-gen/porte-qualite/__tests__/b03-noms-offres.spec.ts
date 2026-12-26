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

describe("nom d'offre générique dans le paragraphe qui suit l'exemple", () => {
  const TITRE = "Comment adapter son offre commerciale sans toucher au prix affiché ?";
  const AVANT =
    "Pour adapter son offre sans toucher au prix affiché, ajoutez de la valeur au lieu de retirer de l'argent.";
  const CALCUL_REEL =
    "Hypothèses de calcul : une prestation vendue 100 € HT coûte 60 € HT à produire, soit 40 € de marge par vente.";
  const APRES =
    "Les bonus qui marchent le mieux coûtent peu à produire et ont une vraie valeur pour le client : un contrôle offert, un délai garanti, un accès prioritaire, un accompagnement après la vente. Les pistes pour les présenter à vos clients figurent sur la page ventes et prospection.";
  const reel = ({ titre = TITRE, avant = AVANT, calcul = CALCUL_REEL, apres = APRES } = {}) =>
    `<h2>${titre}</h2><p>${avant}</p><!--apport:A--><p><em>Exemple type, non tiré d'un client réel.</em></p><p>${calcul}</p><!--/apport--><p>${apres}</p>`;
  const suivi = (apres: string) => statut(reel({ apres }));

  it("le texte réel passe", () => expect(statut(reel())).toBe("ok"));

  it.each([
    ["dans le bloc", { calcul: `${CALCUL_REEL} Avec un accompagnement.` }],
    ["dans le titre", { titre: "Proposer un accompagnement sans toucher au prix affiché ?" }],
    ["dans le paragraphe avant", { avant: `${AVANT} Par exemple un accompagnement.` }],
  ])("le mot « accompagnement » %s : refusé", (_ou, partie) =>
    expect(statut(reel(partie))).toBe("echec"),
  );

  // Base admise, puis un seul ajout à la fois : chaque cas ne ferme que par sa condition.
  const BASE = "Proposez un accompagnement après la vente.";

  it.each([
    BASE,
    "Proposez une formation, un audit ou UNE mise en place.",
    "Proposez une mise\u00a0en\u2011place.",
  ])("admis : %s", (apres) => expect(suivi(apres)).toBe("ok"));

  it.each([
    "Cette formation se déroule dans vos locaux.",
    "La formation coûte 70 €.",
    "Une formation de ce type se réserve en ligne.",
    "Notre accompagnement dure un mois.",
  ])("refusé : %s", (apres) => expect(suivi(apres)).toBe("echec"));

  it.each([
    // (a) mot maison
    "Nous le faisons.",
    "Voici nos idées.",
    "C'est notre idée.",
    "Voyez Axion.",
    "Voyez la Journee IA.",
    "Voyez le diagnostic\u00a0IA.",
    // (c) montant
    "Il vaut 70 €.",
    "Il vaut 70EUR.",
    "Il vaut 70 euros.",
    "Comptez en euros.",
    "Le prix est HT.",
    "Le prix est TTC.",
    // (d) renvoi
    "Elle est de ce type.",
    "Elle est de ce genre.",
    "Choisissez-en une comme celle-ci.",
    "Choisissez-en un comme CELUI\u2011CI.",
    "Choisissez-les comme celles-ci.",
    "Choisissez-les comme ceux-ci.",
    "Un service similaire existe.",
    "Des services identiques existent.",
    // (e) appel à agir
    "À réserver tôt.",
    "Les réservations ouvrent.",
    "L'inscription est ouverte.",
    "Demandez un devis.",
    "Prenez rendez-vous.",
    "Prenez rendez\u2011vous.",
    "Contactez le vendeur.",
    "Tout se passe en ligne.",
  ])("un seul ajout ferme l'exception : %s", (ajout) =>
    expect(suivi(`${BASE} ${ajout}`)).toBe("echec"),
  );

  // (b) chaque nom d'offre est précédé immédiatement de « un » ou « une »
  it.each([
    "le accompagnement",
    "la formation",
    "les formations",
    "l'accompagnement",
    "l’accompagnement",
    "ce coaching",
    "cet accompagnement",
    "cette formation",
    "ces ateliers",
    "du coaching",
    "au coaching",
    "aux ateliers",
    "des audits",
    "votre accompagnement",
    "vos formations",
    "accompagnement",
    "un petit accompagnement",
    "aucun accompagnement",
    "la mise\u2011en\u2011place",
    "un atelier et la formation",
  ])("« %s » : refusé", (groupe) => expect(suivi(`Proposez ${groupe}.`)).toBe("echec"));
});

describe("introduction placée avant un sous-titre", () => {
  const AVEC_PRIX = bloc("Prix de vente 100 € HT ; coût direct 60 € HT.");

  it.each([
    "<h2>Un cas</h2><p>Voici ce que coûte notre formation :</p><h3>Exemple</h3>",
    "<h2>Un cas</h2><p>Voici ce que facture Axion-IA.com :</p><h3>Exemple</h3>",
    "<p>Chez nous, voici le tarif :</p><h2>Exemple</h2>",
    "<p>Chez nous, voici le tarif :</p><h2>Exemple</h2><h3>Calcul</h3><p> </p>",
    "<p>Un cas &inconnue; :</p><h2>Exemple</h2>",
  ])("refusé : %s", (avant) => expect(statut(`${avant}${AVEC_PRIX}`)).toBe("echec"));

  it("une introduction neutre avant un sous-titre passe", () => {
    const avant = "<h2>Un cas</h2><p>Un boulanger achète sa farine.</p><h3>Exemple</h3>";
    expect(statut(`${avant}${AVEC_PRIX}`)).toBe("ok");
  });
});

describe("le mot « offre »", () => {
  const titre = (t: string) => `<h2>${t}</h2><p>Un cas.</p>${EXEMPLE}`;
  const intro = (t: string) => `<h2>Un cas</h2><p>${t}</p>${EXEMPLE}`;
  const dansBloc = (t: string) => bloc(`${t} ${CALCUL}`);

  it.each([
    "Voici l'offre.",
    "Voici l’offre.",
    "Voyez cette offre.",
    "Voyez votre offre.",
    "Voici une offre.",
    "Offre du mois.",
    "Voici son excellente offre.",
    "Voici les offres.",
  ])("dans l'introduction, « %s » : refusé", (t) => expect(statut(intro(t))).toBe("echec"));

  it.each(["Il adapte son offre.", "Ils revoient leurs offres.", "Elle revoit ses offres."])(
    "dans l'introduction, « %s » : admis",
    (t) => expect(statut(intro(t))).toBe("ok"),
  );

  it.each(["Une offre.", "Il adapte son offre.", "Ils revoient leurs offres."])(
    "dans le bloc, « %s » : refusé",
    (t) => expect(statut(dansBloc(t))).toBe("echec"),
  );

  it("avant un sous-titre aussi : refusé", () => {
    expect(statut(`<p>Voici l'offre.</p><h2>Exemple</h2>${EXEMPLE}`)).toBe("echec");
  });

  it.each(["Axion-IA.com et son offre.", "Axion-IA.com revoit ses offres."])(
    "« %s » : le nom de la maison ferme l'exception malgré « son » ou « ses »",
    (t) => {
      expect(statut(intro(t))).toBe("echec");
      expect(statut(titre(t))).toBe("echec");
      expect(statut(`<p>${t}</p><h2>Exemple</h2>${EXEMPLE}`)).toBe("echec");
    },
  );

  it("seul dans un titre : admis", () => {
    expect(statut(titre("Une offre commerciale"))).toBe("ok");
  });

  it.each(["Notre offre", "Nos offres"])("« %s » : refusé partout", (t) => {
    expect(statut(titre(t))).toBe("echec");
    expect(statut(intro(t))).toBe("echec");
    expect(statut(dansBloc(t))).toBe("echec");
  });

  it("« un bonus offert » ne ferme rien", () => {
    const t = "Un bonus offert, une visite offerte, de quoi offrir.";
    expect(statut(intro(t))).toBe("ok");
    expect(statut(dansBloc(t))).toBe("ok");
  });
});

describe("traits d'union et accents, comme dans le paragraphe suivant", () => {
  it.each([
    "mise-en-place",
    "mise\u2011en\u2011place",
    "journée-IA",
    "Journee IA",
    "diagnostic-IA",
    "le nôtre",
  ])("« %s » dans le bloc, le titre ou l'introduction : refusé", (mot) => {
    expect(statut(bloc(`Voir ${mot}. ${CALCUL}`))).toBe("echec");
    expect(statut(`<h2>Voir ${mot}</h2>${EXEMPLE}`)).toBe("echec");
    expect(statut(`<h2>Un cas</h2><p>Voir ${mot}.</p>${EXEMPLE}`)).toBe("echec");
  });
});

describe("1 490 €, prix affiché au public", () => {
  it("dans un exemple : refusé", () => {
    expect(statut(bloc("Prix de vente : 1 490 € HT."))).toBe("echec");
  });

  it("hors exemple : admis", () => {
    expect(statut("<p>La Journée IA coûte 1 490 € HT.</p>")).toBe("ok");
  });
});
