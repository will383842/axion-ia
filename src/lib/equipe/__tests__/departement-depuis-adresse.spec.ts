import { describe, expect, it } from "vitest";
import { departementDepuisAdresse, departementDuCodePostal } from "../departement-depuis-adresse";

describe("departementDuCodePostal", () => {
  it.each([
    ["74000", "74"],
    ["75008", "75"],
    ["01000", "01"],
    ["20000", "2A"],
    ["20167", "2A"],
    ["20200", "2B"],
    ["20600", "2B"],
    ["97100", "971"],
    ["97200", "972"],
    ["97600", "976"],
  ])("%s → %s", (cp, dep) => expect(departementDuCodePostal(cp)).toBe(dep));
  it.each([
    "",
    null,
    undefined,
    "7400",
    "740000",
    "abcde",
    "00000",
    "98000",
    "98600",
    "99999",
    "96000",
  ])("%s → null (jamais un département inventé)", (cp) =>
    expect(departementDuCodePostal(cp as string | null)).toBeNull(),
  );
});

describe("departementDepuisAdresse", () => {
  it("lit le code postal et ne rend que le département", () => {
    expect(departementDepuisAdresse("12 rue des Lilas, 74000 Annecy")).toBe("74");
    expect(departementDepuisAdresse("BP 12345, 69003 Lyon")).toBe("69");
    expect(departementDepuisAdresse("12 rue, 38000 Grenoble, 38100 Grenoble")).toBe("38");
  });
  it("écarte les boîtes postales : « 38000 Grenoble BP 20123 » donne l'Isère, pas la Corse", () => {
    expect(departementDepuisAdresse("38000 Grenoble BP 20123")).toBe("38");
    expect(departementDepuisAdresse("38000 Grenoble B.P. 20123")).toBe("38");
    expect(departementDepuisAdresse("38000 Grenoble CS 20123")).toBe("38");
    expect(departementDepuisAdresse("38000 Grenoble TSA 20123")).toBe("38");
    expect(departementDepuisAdresse("38000 Grenoble boîte postale 20123")).toBe("38");
    expect(departementDepuisAdresse("BP 20123 38000 Grenoble")).toBe("38");
  });
  it("« 38000 Grenoble CEDEX 9 » fonctionne", () => {
    expect(departementDepuisAdresse("38000 Grenoble CEDEX 9")).toBe("38");
    expect(departementDepuisAdresse("12 rue Haxo, 38000 Grenoble Cedex")).toBe("38");
  });
  it("un code en fin d'adresse est retenu ; un nombre au milieu d'un texte ne l'est pas", () => {
    expect(departementDepuisAdresse("12 rue des Lilas 74000")).toBe("74");
    expect(departementDepuisAdresse("Rue des Lilas, 74000, France")).toBe("74");
    expect(departementDepuisAdresse("45000 12 rue de la Paix")).toBeNull();
  });
  it("deux codes de départements DIFFÉRENTS : null, jamais un département inventé", () => {
    expect(departementDepuisAdresse("12 rue, 38000 Grenoble, 74000 Annecy")).toBeNull();
  });
  it("adresse sans code postal ou illisible : null", () => {
    expect(departementDepuisAdresse(null)).toBeNull();
    expect(departementDepuisAdresse("rue sans numéro, Annecy")).toBeNull();
    expect(departementDepuisAdresse("1234567 Annecy")).toBeNull();
  });
});
