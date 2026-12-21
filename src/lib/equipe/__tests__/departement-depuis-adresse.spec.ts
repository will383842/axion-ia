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
  it("lit le dernier code postal et ne rend que le département", () => {
    expect(departementDepuisAdresse("12 rue des Lilas, 74000 Annecy")).toBe("74");
    expect(departementDepuisAdresse("BP 12345, 69003 Lyon")).toBe("69");
    expect(departementDepuisAdresse("12 rue, 38000 Grenoble, 74000 Annecy")).toBe("74");
  });
  it("adresse sans code postal ou illisible : null", () => {
    expect(departementDepuisAdresse(null)).toBeNull();
    expect(departementDepuisAdresse("rue sans numéro, Annecy")).toBeNull();
    expect(departementDepuisAdresse("1234567 Annecy")).toBeNull();
  });
});
