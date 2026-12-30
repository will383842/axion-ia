import { describe, expect, it } from "vitest";
import { CONDITION_GARANTIE, GARANTIE_PHRASE } from "@/content/journee-ia-commun";
import { extractClaimsComplet } from "../claims-extractor";
import { phrasesSansPreuveDeLaSortie, releverPhrasesSansPreuve } from "../phrases-sans-preuve";

const genres = (html: string) => releverPhrasesSansPreuve(html).map((p) => p.genre);

describe("promesse de résultat écrite en lettres : relevée", () => {
  it.each([
    "Votre chiffre d'affaires va doubler en trois mois, c'est garanti, sinon vous êtes remboursé.",
    "Votre chiffre d’affaires va doubler en trois mois.",
    "Vos ventes tripleront dès le printemps.",
    "Avec cette méthode, les marges vont exploser.",
    "Vous allez économiser beaucoup d'argent dès la première semaine.",
    "Vous gagnerez des heures chaque semaine.",
    "Vous allez réduire vos charges sans effort.",
    "Des résultats garantis pour toutes les petites entreprises.",
    "C'est garanti.",
    "Nous vous promettons une année sans retard.",
    "La méthode garantit une hausse de la productivité.",
    "Satisfait ou remboursé.",
    "Vous serez intégralement remboursé si rien ne change.",
    "La journée vous est remboursée intégralement.",
    // Une négation ou une mise en garde d'une AUTRE proposition n'excuse pas la promesse.
    "Ne perdez plus de temps, votre chiffre d'affaires va doubler.",
    "Évitez les erreurs : votre chiffre d'affaires va doubler.",
  ])("%s", (phrase) => {
    expect(genres(`<p>${phrase}</p>`)).toEqual(["promesse"]);
  });

  it("le cas du rapport échappe à l'extracteur d'affirmations : le trou est réel", () => {
    expect(
      extractClaimsComplet("Votre chiffre d'affaires va doubler en trois mois, c'est garanti."),
    ).toEqual([]);
  });

  it("dans un exemple annoncé fictif, une promesse faite au lecteur reste une promesse", () => {
    expect(
      genres("<p>Imaginons un cabinet comptable. Votre chiffre d'affaires va doubler.</p>"),
    ).toEqual(["promesse"]);
  });
});

describe("promesse : pas de fausse alerte", () => {
  it.each([
    "Aucun résultat n'est garanti.",
    "Le gain n'est pas garanti, il dépend de vos dossiers.",
    "Votre chiffre d'affaires ne va pas doubler tout seul.",
    "Votre chiffre d'affaires va-t-il doubler ?",
    "Méfiez-vous d'un vendeur : votre chiffre d'affaires va doubler, dit-il.",
    "Un prestataire qui garantit des économies doit le prouver par écrit.",
    "Vous gagnerez à comparer trois devis.",
    "Vous allez gagner à préparer la réunion.",
    "La garantie décennale couvre les travaux du bâtiment.",
    "Le chiffrement garantit la confidentialité des échanges.",
    "Les frais sont remboursés par l'assurance.",
    "Vérifier la demande de retour et préparer l'échange ou le remboursement.",
    "On promet de le corriger, puis on oublie.",
    "Les données de vos clients : protection garantie par contrat.",
    "Le volume de documents va augmenter avec la facture électronique.",
    "Vous allez réduire la liste à trois outils.",
    "Commencez par une seule tâche, puis mesurez le temps passé avant et après.",
    "Le but est d'alléger les charges et de protéger vos marges.",
  ])("%s", (phrase) => {
    expect(genres(`<p>${phrase}</p>`)).toEqual([]);
  });

  it("la garantie de la maison, écrite comme dans les tarifs", () => {
    expect(genres(`<p>${GARANTIE_PHRASE} ${CONDITION_GARANTIE}</p>`)).toEqual([]);
    expect(genres(`<p>${GARANTIE_PHRASE.replace(/’/g, "'")}</p>`)).toEqual([]);
  });

  it("la garantie de la maison n'excuse pas la phrase d'à côté", () => {
    expect(genres(`<p>${GARANTIE_PHRASE} Vos ventes vont doubler.</p>`)).toEqual(["promesse"]);
  });
});

describe("client ou personne nommés avec un résultat : relevés", () => {
  it.each([
    "La société Duval, à Lyon, a récupéré deux jours par semaine grâce à cette méthode.",
    "Duval Transports a réduit ses délais de moitié.",
    "Sophie Martin, gérante d'une imprimerie, a gagné une journée par semaine.",
    "Le garage auto Lemoine économise des heures chaque semaine.",
    "M. Bernard a doublé son chiffre d'affaires.",
    "Chez Martin & Fils, l'équipe a récupéré ses vendredis après-midi et du temps.",
    "Karim a divisé par deux le temps passé sur ses devis.",
    "Deux jours par semaine ont été récupérés par la société Duval.",
    "Prenons l'exemple de la société Duval, qui a récupéré deux jours par semaine.",
    "Par exemple, la menuiserie Leroy a triplé ses commandes.",
  ])("%s", (phrase) => {
    expect(genres(`<p>${phrase}</p>`)).toEqual(["client-nomme"]);
  });
});

describe("client nommé : pas de fausse alerte", () => {
  it.each([
    "Une entreprise de menuiserie peut récupérer du temps sur ses devis.",
    "L'équipe a récupéré deux heures sur la saisie.",
    "Cela a réduit le temps de saisie.",
    "ChatGPT a réduit ses coûts d'accès cette année.",
    "La société Duval a changé de logiciel.",
    "La société Duval n'a pas réduit ses coûts.",
    "Axion-IA.com a réduit le temps de préparation de ses propres devis.",
    "Exemple type, non tiré d'un client réel. La société Duval a récupéré deux jours par semaine.",
    "Imaginons la menuiserie Leroy. La menuiserie Leroy a triplé ses commandes.",
  ])("%s", (phrase) => {
    expect(genres(`<p>${phrase}</p>`)).toEqual([]);
  });

  it("un intertitre « exemple fictif » couvre sa section, pas la suivante", () => {
    const p = "<p>La société Duval a récupéré deux jours par semaine.</p>";
    expect(genres(`<h2>Un exemple fictif</h2>${p}`)).toEqual([]);
    expect(genres(`<h2>Un exemple fictif</h2><p>Rien.</p><h2>Les faits</h2>${p}`)).toEqual([
      "client-nomme",
    ]);
  });

  it("organisme public : avec sa source oui, sans source non", () => {
    const lien = '<a href="https://www.francenum.gouv.fr/">France Num</a>';
    const phrase = "France Travail a réduit les délais de réponse aux entreprises";
    expect(genres(`<p>${phrase}, indique ${lien}.</p>`)).toEqual([]);
    expect(genres(`<p>${phrase}.</p>`)).toEqual(["client-nomme"]);
  });

  it("un client privé reste relevé même avec un lien, mais il est dit « sourcé »", () => {
    const html =
      '<p>La société Duval a récupéré deux jours par semaine, selon <a href="https://www.francenum.gouv.fr/">France Num</a>.</p>';
    expect(releverPhrasesSansPreuve(html)).toMatchObject([
      { genre: "client-nomme", sourcee: true },
    ]);
  });

  it("actualité : une entreprise nommée par la dépêche n'est pas inventée", () => {
    const html = "<p>La société Duval a doublé ses ventes.</p>";
    expect(releverPhrasesSansPreuve(html, { texteSource: "Duval double ses ventes" })).toEqual([]);
    expect(releverPhrasesSansPreuve(html, { texteSource: "Autre sujet" })).toHaveLength(1);
  });
});

describe("sortie de génération", () => {
  it("lit tous les champs publiés, sans doublon", () => {
    const promesse = "Vos ventes vont doubler.";
    const r = phrasesSansPreuveDeLaSortie({
      title: "Un titre",
      directAnswer: promesse,
      bodyHtml: `<p>${promesse}</p>`,
      faq: [{ question: "Pourquoi ?", answer: "La société Duval a récupéré du temps." }],
    });
    expect(r.map((p) => p.genre)).toEqual(["promesse", "client-nomme"]);
  });
  it("sortie absente ou abîmée : rien, sans lever", () => {
    expect(phrasesSansPreuveDeLaSortie(null)).toEqual([]);
    expect(phrasesSansPreuveDeLaSortie({ faq: "x", bodyHtml: 3 })).toEqual([]);
  });
});
