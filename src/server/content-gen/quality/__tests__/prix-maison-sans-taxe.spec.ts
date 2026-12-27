/**
 * B2 : un prix de la maison écrit sans « HT » (ou dans un tableau) est refusé sans forçage, et
 * une phrase légitime qui parle d'argent n'est jamais prise pour un prix de la maison.
 */
import { describe, expect, it } from "vitest";
import { evaluerB03 } from "../../porte-qualite/criteres/doctrine";
import { contenuDepuisSortie } from "../../porte-qualite/observation";
import { messageRefusNonForcable, pointsNonForcables } from "../refus-non-forcables";

const TYPE = "blog_from_title";
const sortie = (corps: string, plus: Record<string, unknown> = {}) => ({
  title: "Un titre d'article",
  metaDescription: "Une description courte.",
  bodyHtml: corps,
  bodyText: "",
  ...plus,
});
const prix = (corps: string, plus?: Record<string, unknown>) =>
  pointsNonForcables(TYPE, sortie(corps, plus)).filter((p) => p.nature === "prix");

describe("prix de la maison : refusés", () => {
  const AUDIT = "Axion-IA.com propose un audit.";
  it.each([
    `<p>${AUDIT} Son prix : 3 500 € HT.</p>`,
    `<p>${AUDIT} Le tarif est de 3 500 € HT.</p>`,
    "<table><tr><td>Notre audit</td><td>3 500 € HT</td></tr></table>",
    `<p>${AUDIT} Son prix : 3 500 €.</p>`,
    `<p>${AUDIT} Le tarif est de 3 500 €.</p>`,
    `<p>${AUDIT} Il coûte 3 500 €.</p>`,
    "<table><tr><td>Notre audit</td><td>3 500 €</td></tr></table>",
  ])("les sept textes de la relecture : %s", (corps) => {
    expect(prix(corps)).toHaveLength(1);
    expect(messageRefusNonForcable(TYPE, sortie(corps))).toContain("3 500 €");
  });

  it.each([
    "<p>Notre audit coûte 3 500 euros.</p>",
    "<p>Notre audit : 3 500 €.</p>",
    "<p>Nous facturons la mission 3 500 €.</p>",
    "<p>Axion-IA.com facture 3 500 €.</p>",
    "<p>La journée IA est proposée à partir de 2 900 €.</p>",
    "<p>Le prix de notre audit est de 3 500 €.</p>",
    "<p>Notre audit, qui réduit vos coûts, coûte 3 500 €.</p>",
    "<p>Notre audit coûte 3 500 € et peut faire gagner 12 000 €.</p>",
    `<p>${AUDIT}</p><p>Ce tarif : 3 500 €.</p>`,
    `<p>${AUDIT} Il dure deux jours. Vous recevez un rapport. Son coût : 3 500 €.</p>`,
    `<p>${AUDIT} Comptez 3 500 €.</p>`,
    `<p>${AUDIT} Cet audit coûte 3 500 €.</p>`,
    "<h2>Nos tarifs</h2><p>La journée complète : 4 200 €.</p>",
    "<h2>Nos tarifs</h2><table><tr><td>Atelier</td><td>4 200 €</td></tr></table>",
    "<table><tr><th>Critère</th><th>Axion-IA.com</th></tr><tr><td>Prix</td><td>3 500 €</td></tr></table>",
    "<p>Notre formation à Copilot coûte 1 900 €.</p>",
  ])("autres formes : %s", (corps) => {
    expect(prix(corps).length).toBeGreaterThan(0);
  });

  it.each([
    "Pour 3 500 €, nous vous faisons gagner dix heures par semaine.",
    "Nous automatisons vos relances pour 4 500 € et vous récupérez deux jours par mois.",
    "Notre forfait de 4 900 € fait gagner dix heures par semaine à votre équipe.",
    "Notre formation (1 900 €) fait gagner deux heures par semaine à chaque salarié.",
    "Investissez 3 500 € dans notre audit et récupérez votre mise en trois mois.",
    "Pour 3 500 €, nous vous faisons économiser 12 000 €.",
    "Nous vous faisons gagner dix heures par semaine pour 3 500 €.",
  ])("un prix et un gain dans la même phrase : %s", (phrase) => {
    expect(prix(`<p>${phrase}</p>`).length).toBeGreaterThan(0);
    expect(messageRefusNonForcable(TYPE, sortie(`<p>${phrase}</p>`))).not.toBeNull();
  });

  it("dans la FAQ : la réponse suit la question", () => {
    const faq = [{ question: "Combien coûte un audit Axion-IA.com ?", answer: "3 500 €." }];
    expect(prix("<p>Vu.</p>", { faq })).toHaveLength(1);
  });

  it("la cellule citée se retrouve telle quelle dans le texte", () => {
    const corps = "<table><tr><td>Notre audit</td><td>3 500 €</td></tr></table>";
    expect(prix(corps)[0]!.phrase).toBe("3 500 €");
  });

  it("le tarif de la grille passe", () => {
    expect(prix("<p>La Journée IA coûte 1 490 €.</p>")).toEqual([]);
    expect(prix("<table><tr><td>Notre Journée IA</td><td>1 490 €</td></tr></table>")).toEqual([]);
  });

  it("le comportement de B03 n'a pas bougé", () => {
    const b03 = (corps: string) => evaluerB03(contenuDepuisSortie(TYPE, sortie(corps))!).statut;
    expect(b03(`<p>${AUDIT} Son prix : 3 500 €.</p>`)).toBe("ok");
    expect(b03(`<p>${AUDIT} Son prix : 3 500 € HT.</p>`)).toBe("echec");
  });
});

describe("phrases légitimes : aucun prix de la maison", () => {
  const NOUS = "Nous aidons les entreprises.";
  // La maison est nommée juste avant : un renvoi trop large se verrait. « Notre » et « Nous »
  // écrits AVEC le montant relèvent de B03, d'où la seconde série, sans B03.
  const PASSENT = [
    "Prenons un exemple : un lot acheté 2 000 euros et revendu 3 000 euros.",
    "Le fournisseur propose un contrat. Son prix : 4 200 euros.",
    "Copilot est un outil de Microsoft. Le tarif est de 28 euros par mois.",
    "ChatGPT Team coûte 25 euros par mois.",
    "Le coût d'une erreur de saisie est de 3 000 euros.",
    "Le prix d'une machine neuve est de 20 000 euros.",
    "Une imprimante est utile. Son prix : 2 000 euros.",
    "Le salaire médian est de 2 100 euros.",
    "L'aide peut atteindre 5 000 euros.",
    "Le seuil légal est fixé à 40 000 euros.",
    "L'amende peut atteindre 15 000 euros.",
    "Le chiffre d'affaires passe de 200 000 à 240 000 euros.",
    "Le gain est de 3 500 euros par an.",
    "Une panne coûte 5 000 euros par jour.",
    "Sur le marché, un audit IA coûte entre 2 000 et 6 000 euros.",
    "La remise réduit le coût de 3 500 euros.",
    "Comptez 25 euros par mois pour un abonnement ChatGPT.",
  ];
  it.each(PASSENT)("%s", (phrase) => {
    expect(prix(`<p>${phrase}</p>`)).toEqual([]);
    expect(prix(`<p>${NOUS} ${phrase}</p>`)).toEqual([]);
    expect(prix(`<p>${NOUS}</p><p>${phrase}</p>`)).toEqual([]);
  });

  it.each([
    "<table><tr><th>Fournisseur</th><th>Prix</th></tr><tr><td>Microsoft Copilot</td><td>28 €</td></tr><tr><td>Fournisseur B</td><td>4 200 €</td></tr></table>",
    "<table><tr><td>Dupont Conseil</td><td>4 200 €</td></tr><tr><td>Cabinet B</td><td>6 000 €</td></tr></table>",
    "<table><tr><th>Poste</th><th>Gain</th></tr><tr><td>Relances</td><td>12 000 €</td></tr></table>",
  ])("tableau de tiers : %s", (corps) => {
    expect(prix(`<p>${NOUS}</p>${corps}`)).toEqual([]);
  });

  it.each([
    "Notre client a économisé 3 500 euros par an.",
    "Notre client a économisé près de 3 500 euros par an.",
    "Nous avons aidé une entreprise de 40 salariés à récupérer 12 000 euros de factures impayées.",
  ])("la maison et un gain dans la même phrase : %s", (phrase) => {
    expect(prix(`<p>${phrase}</p>`)).toEqual([]);
    expect(messageRefusNonForcable(TYPE, sortie(`<p>${phrase}</p>`))).toBeNull();
  });
});
