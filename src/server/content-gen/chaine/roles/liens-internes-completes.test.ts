import { describe, expect, it } from "vitest";
import { completerLiensInternes } from "./pages-reelles";

describe("completerLiensInternes (B13 : 3 liens)", () => {
  it("complète à 3 utilisables, dans l'ordre, sans doublon", () => {
    expect(completerLiensInternes(["/fr/a"], ["/fr/a", "/fr/b", "/fr/c", "/fr/d"])).toEqual([
      "/fr/a",
      "/fr/b",
      "/fr/c",
    ]);
  });
  it("n'ajoute jamais /appel, une page d'offre ni un lien hors /fr", () => {
    expect(
      completerLiensInternes(
        ["/fr/a"],
        [
          "/appel",
          "/fr/appel",
          "/fr/journee-ia",
          "/fr/contact",
          "/en/x",
          "https://autre.com/fr/z",
          "/fr/b",
          "/fr/c",
        ],
      ),
    ).toEqual(["/fr/a", "/fr/b", "/fr/c"]);
  });
  it("la page d'offre du plan ne compte pas dans les 3", () => {
    expect(
      completerLiensInternes(["/fr/a", "/fr/journee-ia"], ["/fr/b", "/fr/c", "/fr/d"]),
    ).toEqual(["/fr/a", "/fr/journee-ia", "/fr/b", "/fr/c"]);
  });
  it("faute de candidats, ne baisse pas le seuil : rend ce qu'il y a", () => {
    expect(completerLiensInternes(["/fr/a"], ["/appel"])).toEqual(["/fr/a"]);
  });
});
