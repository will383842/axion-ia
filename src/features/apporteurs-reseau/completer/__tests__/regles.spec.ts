import { describe, expect, it } from "vitest";

import { normaliserComplement, TYPES_COMPLEMENT } from "../regles";

const valeur = (type: string, brut: string) => {
  const c = normaliserComplement(type, brut);
  return c.ok ? c.valeur : null;
};

describe("« Compléter » : liste fermée", () => {
  it("cinq types, aucun de personne", () => {
    expect([...TYPES_COMPLEMENT]).toEqual([
      "telephone",
      "adresse",
      "code_postal",
      "ville",
      "page_linkedin",
    ]);
  });

  it.each(["nom", "prenom", "email", "fonction", "contact", "note", ""])(
    "le type « %s » est refusé",
    (type) => expect(valeur(type, "Camille Exemple")).toBeNull(),
  );

  it.each([
    ["telephone", "01 23 45 67 89", "+33123456789"],
    ["telephone", "+33 (0)1 23 45 67 89", "+33123456789"],
    ["code_postal", "38000", "38000"],
    ["ville", "Saint-Martin-d'Hères cedex 9", "Saint-Martin-d'Hères cedex 9"],
    ["adresse", "12  rue des Exemples", "12 rue des Exemples"],
    ["adresse", "ZA des Pins", "ZA des Pins"],
    [
      "page_linkedin",
      "https://fr.linkedin.com/company/societe-exemple/",
      "https://www.linkedin.com/company/societe-exemple",
    ],
  ])("%s : « %s » accepté", (type, brut, attendu) => expect(valeur(type, brut)).toBe(attendu));

  it.each([
    ["telephone", "Camille au 01 23 45 67 89"],
    ["telephone", "12 34"],
    ["code_postal", "3800"],
    ["ville", "Grenoble, Mme Exemple"],
    ["ville", "M. Exemple"],
    ["ville", "a@exemple.fr"],
    ["adresse", "Camille Exemple"],
    ["adresse", "12 rue des Exemples, à l'attention de Camille"],
    ["adresse", "Chez Mme Exemple, 3 rue Haute"],
    ["adresse", "3 rue Haute\ncamille"],
    ["adresse", `rue ${"a".repeat(200)}`],
    ["page_linkedin", "https://www.linkedin.com/in/camille-exemple"],
    ["page_linkedin", "https://www.linkedin.com/company/x?trk=1"],
    ["page_linkedin", "http://www.linkedin.com/company/x"],
  ])("%s : « %s » refusé", (type, brut) => expect(valeur(type, brut)).toBeNull());
});
