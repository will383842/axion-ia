/**
 * Train 17, relecture : une phrase qui relie des nombres sous le tableau est vraie COMME RELATION, ou
 * refusée. Chiffres inventés.
 */
import { describe, expect, it } from "vitest";
import { marquerBlocsExemple } from "../blocs-exemple";

const ligne = (...c: string[]) => `<tr>${c.map((x) => `<td>${x}</td>`).join("")}</tr>`;
const MARGE = `<p>Hypothèses de calcul : 40 dossiers par mois, 6 € de stock oublié par dossier.</p><table><tr><th>Poste</th><th>Sans règle</th><th>Avec règle</th></tr>${ligne("Marge", "300 €", "540 €")}</table>`;
const heures = (pointageAvant = "80 h", total = "Total") =>
  `<p>Hypothèses de calcul : 12 salariés, une feuille par semaine.</p><table><tr><th>Poste</th><th>Saisie à la main</th><th>Avec l'IA</th></tr>${ligne("Pointage", pointageAvant, "20 h")}${ligne("Relances", "72 h", "12 h")}${ligne(total, "152 h", "32 h")}</table>`;

const admise = (exemple: string, phrase: string): boolean => {
  const segments = `${exemple}<p>${phrase}</p>`.split(/(?=<(?:p|li|td|h2|h3)[\s>])/i);
  return marquerBlocsExemple(segments).at(-1) === true;
};

describe("relations vraies : admises", () => {
  it.each([
    "L'écart de 240 € vient de 40 dossiers à 6 € chacun.",
    "Dans cet exemple, l'écart de <strong>240 €</strong> vient de 40 dossiers à 6 €.",
    "L'écart de 240 € vient des 40 dossiers, soit 6 € par dossier.",
    "L'écart de la ligne « Marge » de 240 € vient des 40 dossiers.",
    "Il reste à contrôler les 40 dossiers.",
  ])("marge : %s", (phrase) => {
    expect(admise(MARGE, phrase)).toBe(true);
  });

  it.each([
    "Sur les 120 heures rendues, 60 viennent du pointage proposé par l'IA.",
    "Sur les 120 heures rendues, 60 heures viennent de la ligne « Relances ».",
    "Sur les 120 h en moins, 60 h viennent du pointage.",
  ])("heures : %s", (phrase) => {
    expect(admise(heures(), phrase)).toBe(true);
  });

  it("heures : sans ligne de total, la somme des écarts fait foi", () => {
    const sansTotal = heures().replace(/<tr><td>Total.*?<\/tr>/, "");
    const phrase = "Sur les 120 heures rendues, 60 viennent du pointage.";
    expect(admise(sansTotal, phrase)).toBe(true);
    expect(admise(sansTotal, phrase.replace("120", "132"))).toBe(false);
  });

  it("heures : l'unité peut être dite par le libellé de la ligne", () => {
    const nu = heures()
      .replace(/(\d) h</g, "$1<")
      .replace("Pointage", "Heures de pointage")
      .replace("Relances", "Heures de relance")
      .replace("Total", "Total des heures");
    expect(admise(nu, "Sur les 120 heures rendues, 60 viennent du pointage.")).toBe(true);
  });
});

describe("relations fausses ou non reconnues : refusées", () => {
  it.each([
    "L'écart de 240 € vient de 40 dossiers à 14 € chacun.",
    "L'écart de 240 € vient de 40 dossiers à 8 € chacun.",
    "L'écart de 240 € vient de 40 dossiers à 300 € chacun.",
    "L'écart de 240 € vient de 40 dossiers à 7,50 € chacun.",
    "L'écart de 240 € vient de 90 dossiers.",
    "L'écart de 240 € vient de 90 dossiers à 6 € chacun.",
    "L'écart de 240 € vient de 50 dossiers à 4,80 € chacun.",
    "L'écart de 540 € vient de 90 dossiers à 6 € chacun.",
    "L'écart de 300 € vient des 40 dossiers.",
    "L'écart de 240 € représente 14 € par dossier.",
    "L'écart de 240 € représente 6,01 € par dossier.",
    "L'écart de 240 € représente 6 € par facture.",
    "L'écart de 240 € vient des 40 dossiers, soit 8 € par dossier.",
    "L'écart de 240 € vient de 6 dossiers à 40 € chacun.",
    "L'écart de coût de 240 € vient de 40 dossiers à 6 € chacun.",
    "L'écart de 240 € vient de la concurrence : 40 dossiers à 6 € chacun.",
    "L'écart de 240 € vient sans risque des 40 dossiers.",
    "L'écart de 240 € vient surtout des 40 dossiers.",
    "L'écart de 240 € vient des 40 dossiers perdus.",
    "Il reste à encaisser 240 €.",
    "Il reste à encaisser 240 € sur les 40 dossiers.",
    "Il reste à vérifier les 90 dossiers.",
    "Il reste à vérifier les 40 dossiers avant de retenir les 300 € de la colonne « Avec règle ».",
    "L'écart de 240 € vient de 40 dossiers à 6 € chacun. Il reste 999 € à trouver.",
    "Pour ces lots, 40 dossiers à 6 € donnent 300 €.",
    "Pour ces lots, l'écart de 240 € est celui de 40 dossiers à 14 €.",
    "La quantité de 40 dossiers à 14 € donne un écart de 240 €.",
    "Pour ces lots, l'écart de 240 € est de 14 € par dossier.",
    "Pour ces lots, l'écart de 240 € est de 40 € par dossier.",
    "Pour ces lots, 240 € font 46 € par dossier.",
    "Pour ces lots, 46 dossiers donnent 240 €.",
    "L'écart de 240 € s'explique par 40 dossiers à 14 €.",
    "L'écart de 240 € provient de 34 dossiers.",
    "L'écart de 240 dossiers vient de 40 dossiers à 6 € chacun.",
    "L'écart de 240 € vient de 40 dossiers à 6 heures chacun.",
    "L'écart de - 240 € vient de 40 dossiers à 6 € chacun.",
    "Il reste 40 dossiers à 14 € à relancer.",
  ])("marge : %s", (phrase) => {
    expect(admise(MARGE, phrase)).toBe(false);
  });

  it.each([
    "Sur les 120 heures rendues, 80 viennent du pointage proposé par l'IA.",
    "Sur les 120 heures rendues, 20 viennent du pointage.",
    "Sur les 152 heures rendues, 60 viennent du pointage.",
    "Sur les 60 heures rendues, 120 viennent du pointage.",
    "Sur les 120 heures rendues, 60 viennent de la paie.",
    "Sur les 120 heures rendues, 60 € viennent du pointage.",
    "Sur les 120 € rendus, 60 € viennent du pointage.",
    "Sur les 120 heures rendues, 120 viennent du total.",
    "Sur les 120 heures rendues, 60 viennent sans risque du pointage.",
    "Sur les 120 heures rendues, 60 viennent du pointage garanti par l'IA.",
    "Sur les 120 jours rendus, 60 viennent du pointage.",
  ])("heures : %s", (phrase) => {
    expect(admise(heures(), phrase)).toBe(false);
  });

  it("heures : un poste qui augmente n'a rien rendu", () => {
    const pire = heures("80 h").replace("80 h</td><td>20 h", "20 h</td><td>80 h");
    expect(admise(pire, "Sur les 120 heures rendues, 60 viennent du pointage.")).toBe(false);
  });

  it("heures : « par l'IA » refusé quand l'exemple n'en parle pas", () => {
    const sansIa = heures().replace("Avec l'IA", "Avec règle");
    expect(
      admise(sansIa, "Sur les 120 heures rendues, 60 viennent du pointage proposé par l'IA."),
    ).toBe(false);
  });

  it("deux quantités du même nom : on ne sait pas par quoi l'écart est divisé", () => {
    const double = MARGE.replace(
      "40 dossiers par mois",
      "40 dossiers par mois, 10 dossiers en retard",
    );
    expect(admise(double, "L'écart de 240 € représente 24 € par dossier.")).toBe(false);
  });
});
