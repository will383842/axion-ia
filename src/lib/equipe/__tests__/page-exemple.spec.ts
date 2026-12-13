/**
 * @vitest-environment node
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/site-url", () => ({ SITE_URL: "https://axion-ia.com" }));

import { PAGE_EXEMPLE_PAR_DEFAUT, lienPageExemple, lireSlugsExemple } from "../page-exemple";

function lecteur(slugs: string[], publies: string[]) {
  return { slugs: async () => slugs, estPublie: async (s: string) => publies.includes(s) };
}

describe("lireSlugsExemple", () => {
  it("garde les slugs de bonne forme, trois au plus, dans l'ordre", () => {
    expect(lireSlugsExemple(["a-b", "c", "d", "e"])).toEqual(["a-b", "c", "d"]);
  });
  it.each([
    ["x"],
    [{}],
    [[1]],
    [["../x"]],
    [["a b"]],
    [null],
    [undefined],
    [[`${"a".repeat(121)}`]],
  ])("valeur illisible %j → []", (v) => {
    expect(lireSlugsExemple(v)).toEqual([]);
  });
});

describe("lienPageExemple", () => {
  it("liste vide → page de Williams", async () => {
    expect(await lienPageExemple(lecteur([], []))).toBe("/fr/equipe/williams");
    expect(PAGE_EXEMPLE_PAR_DEFAUT).toBe("/fr/equipe/williams");
  });
  it("saute une page non publiée", async () => {
    expect(await lienPageExemple(lecteur(["marie-lyon", "paul-nantes"], ["paul-nantes"]))).toBe(
      "/fr/equipe/paul-nantes",
    );
  });
  it("aucune publiée → Williams", async () => {
    expect(await lienPageExemple(lecteur(["marie-lyon"], []))).toBe("/fr/equipe/williams");
  });
  it("erreur de lecture → Williams, sans exception", async () => {
    const casse = {
      slugs: async () => {
        throw new Error("base");
      },
      estPublie: async () => true,
    };
    expect(await lienPageExemple(casse)).toBe("/fr/equipe/williams");
    const casse2 = {
      slugs: async () => ["a"],
      estPublie: async () => {
        throw new Error("base");
      },
    };
    expect(await lienPageExemple(casse2)).toBe("/fr/equipe/williams");
  });
  it("absolu → préfixé par l'adresse du site", async () => {
    const l = await lienPageExemple(lecteur(["paul-nantes"], ["paul-nantes"]), true);
    expect(l).toBe("https://axion-ia.com/fr/equipe/paul-nantes");
    expect(await lienPageExemple(lecteur([], []), true)).toBe(
      "https://axion-ia.com/fr/equipe/williams",
    );
  });
});
