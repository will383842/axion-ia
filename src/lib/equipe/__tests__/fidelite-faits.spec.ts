import { describe, expect, it } from "vitest";
import { faitsAbsentsDesReponses } from "../fidelite-faits";

const REPONSES = [
  "Je suis à Lyon. J'ai commencé en 2021 avec 12 clients.",
  "Je travaille avec Notion.",
];

describe("fidélité : faits datés, chiffrés ou nommés", () => {
  it("un fait présent dans les réponses n'est pas signalé (faux positif)", () => {
    expect(
      faitsAbsentsDesReponses("Depuis 2021, j'accompagne 12 clients, avec Notion.", REPONSES),
    ).toEqual([]);
    expect(faitsAbsentsDesReponses("J'ai 1 200 clients.", ["Plus de 1200 clients."])).toEqual([]);
  });
  it.each([
    ["Depuis 2019, j'accompagne des artisans.", "2019"],
    ["J'ai accompagné 30 clients.", "30"],
    ["Je suis passé chez Salesforce l'an dernier.", "salesforce"],
    ["J'ai commencé en mars avec eux.", "mars"],
    ["Je suis diplômé de l'Insa.", "insa"],
  ])("fait absent : %s", (texte, fait) => {
    expect(faitsAbsentsDesReponses(texte, REPONSES)).toContain(fait);
  });
  it("début de phrase, sigles, marque et mots permis ne sont pas des faits", () => {
    expect(
      faitsAbsentsDesReponses(
        "Je suis Camille. Axion-IA.com m'aide avec l'IA et les PME de Lyon.",
        REPONSES,
        { permis: ["Camille", "Lyon"] },
      ),
    ).toEqual([]);
  });
  it("« mai » (le mot) n'est pas une date, « en mai » en est une", () => {
    expect(faitsAbsentsDesReponses("Je mai pas.", [])).toEqual([]);
    expect(faitsAbsentsDesReponses("J'ai commencé en mai.", [])).toContain("mai");
  });
});
