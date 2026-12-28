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
    ["adresse", "12 rue du Docteur Roux", "12 rue du Docteur Roux"],
    ["adresse", "12 rue Madame", "12 rue Madame"],
    ["adresse", "3 promenade du Lac", "3 promenade du Lac"],
    ["adresse", "3 rue Monsieur le Prince, bât. B", "3 rue Monsieur le Prince, bât. B"],
    ["adresse", "10 blvd Voltaire", "10 blvd Voltaire"],
    ["ville", "Saint-M'Hervé", "Saint-M'Hervé"],
    ["adresse", "12 avenue du Président Wilson", "12 avenue du Président Wilson"],
    ["adresse", "12/14 rue Haute", "12/14 rue Haute"],
    ["adresse", "12 rue Haute (bâtiment B)", "12 rue Haute (bâtiment B)"],
    ["adresse", "CS 40123 38000 Grenoble", "CS 40123 38000 Grenoble"],
    ["adresse", "12 av. Foch", "12 av. Foch"],
    ["adresse", "3 rue J. Moulin", "3 rue J. Moulin"],
    ["adresse", "3 rue du Dr. Roux", "3 rue du Dr. Roux"],
    ["adresse", "8 bd. St. Michel, bât. A", "8 bd. St. Michel, bât. A"],
    ["adresse", "5 av. du Gal. Leclerc", "5 av. du Gal. Leclerc"],
    ["adresse", "4 av. du Prés. Wilson", "4 av. du Prés. Wilson"],
    ["adresse", "5 rue Ph. de Girard", "5 rue Ph. de Girard"],
    ["adresse", "4 rue Mgr. Lavarenne", "4 rue Mgr. Lavarenne"],
    [
      "page_linkedin",
      "https://www.linkedin.com/company/l%27atelier",
      "https://www.linkedin.com/company/l%27atelier",
    ],
    [
      "page_linkedin",
      "https://www.linkedin.com/company/l'atelier",
      "https://www.linkedin.com/company/l%27atelier",
    ],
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
    ["adresse", "M.Exemple, 12 rue Haute"],
    ["adresse", "12 rue du Docteur Roux, Mme Exemple"],
    ["adresse", "3 rue Haute, Docteur Exemple"],
    ["page_linkedin", "https://www.linkedin.com/company/.."],
    ["adresse", "Camille Exemple 12 rue Haute"],
    ["adresse", "12 rue Haute + Camille Exemple"],
    ["adresse", "12 rue Haute \\ Camille Exemple"],
    ["adresse", "12 rue Haute • Camille Exemple"],
    ["adresse", "12 rue Haute. Camille Exemple"],
    ["adresse", "12 rue Haute -Camille Exemple"],
    ["adresse", "12 rue Haute, Camille Exemple"],
    ["adresse", "12 rue Haute - Camille Exemple"],
    ["adresse", "12 rue Haute (Camille Exemple)"],
    ["adresse", "12 rue Haute / Camille Exemple"],
    ["adresse", "12 rue Haute, porte Mme Exemple"],
    ["adresse", "Résidence M. Exemple, 12 rue Haute"],
    ["adresse", "12 rue Haute, le président Exemple"],
    ["adresse", "12 rue Haute 06 - 12 - 34 - 56 - 78"],
    ["adresse", "12 rue Haute 06,12,34,56,78"],
    ["adresse", "12 rue Haute +33 6 12 34 56 78"],
    ["adresse", "12 rue Haute \u041C\u043C\u0435 Exemple"],
    ["adresse", "12 rue Haute chez Exemple"],
    ["adresse", "12 rue Haute, att : Camille"],
    ["adresse", "12 rue Haute, gérant Camille Exemple"],
    ["adresse", "12 rue Haute 06 12 34 56 78"],
    ["adresse", "12 rue Haute linkedin.com/in/camille-exemple"],
    ["adresse", "12 rue Haute, Mm\u0435 Exemple"],
    ["adresse", "\uFF2D. Exemple, 12 rue Haute"],
    ["ville", "Me Exemple"],
    ["ville", "chez Exemple"],
    ["code_postal", "00000"],
    ["page_linkedin", "https://www.linkedin.com/company/..%2Fin%2Fcamille-exemple"],
    ["adresse", `rue ${"a".repeat(200)}`],
    ["page_linkedin", "https://www.linkedin.com/in/camille-exemple"],
    ["page_linkedin", "https://www.linkedin.com/company/x?trk=1"],
    ["page_linkedin", "http://www.linkedin.com/company/x"],
  ])("%s : « %s » refusé", (type, brut) => expect(valeur(type, brut)).toBeNull());

  it.each([
    "https://www.linkedin.com/company/l%27atelier",
    `https://www.linkedin.com/company/${"é".repeat(19)}`,
    "https://www.linkedin.com/company/a%26b",
  ])("« %s » : la valeur rangée passe de nouveau les règles à la validation", (brut) => {
    const rangee = valeur("page_linkedin", brut)!;
    expect(valeur("page_linkedin", rangee)).toBe(rangee);
  });

  it("page LinkedIn : 150 signes au plus une fois encodée, refus clair", () => {
    const debut = "https://www.linkedin.com/company/";
    // 99 lettres : 132 signes, accepté ; la même longueur avec des accents, encodés sur 6 signes, refusé.
    const juste = `${debut}${"a".repeat(99)}`;
    expect(valeur("page_linkedin", juste)).toBe(juste);
    for (const trop of [`${debut}${"é".repeat(20)}`, `${debut}${"a".repeat(94)}${"é".repeat(4)}`])
      expect(normaliserComplement("page_linkedin", trop)).toMatchObject({
        ok: false,
        message: expect.stringContaining("trop longue"),
      });
  });
});
