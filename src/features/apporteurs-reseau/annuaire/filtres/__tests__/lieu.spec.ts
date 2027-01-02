// « Où ? » : une ville, un code postal, un département ; et la commune de la personne.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { communeDeLAdresse, resoudreLieu, valeurDuLieu } from "../lieu";

const codes = (saisie: string) => {
  const l = resoudreLieu(saisie);
  return l.genre === "plusieurs"
    ? l.choix.map((c) => (c.genre === "ville" ? c.code : `d${c.code}`))
    : [];
};

describe("resoudreLieu", () => {
  it.each(["Villeurbanne", "  villeurbanne ", "VILLEURBANNE", "69100", "Villeurbanne (69)"])(
    "%j : une seule commune",
    (s) => {
      expect(resoudreLieu(s)).toMatchObject({ genre: "ville", code: "69266", departement: "69" });
    },
  );

  it("le nom exact l'emporte sur les noms qui commencent pareil", () => {
    expect(resoudreLieu("Lyon")).toMatchObject({ genre: "ville", code: "69123" });
    expect(resoudreLieu("Paris")).toMatchObject({ genre: "ville", code: "75056" });
  });

  it("un début de nom : les communes qui commencent ainsi, à choisir", () => {
    expect(resoudreLieu("Villeurb")).toMatchObject({ genre: "ville", code: "69266" });
    expect(codes("Villeneuve").length).toBeGreaterThan(1);
  });

  it("un code postal à plusieurs communes : la liste", () => {
    expect(codes("38200").length).toBeGreaterThan(1);
    expect(codes("38200")).toContain("38544");
  });

  it("un code postal d'arrondissement : l'arrondissement, pas la question", () => {
    expect(resoudreLieu("69003")).toMatchObject({ genre: "ville", code: "69383" });
    expect(resoudreLieu("75011")).toMatchObject({ genre: "ville", code: "75111" });
  });

  it.each([
    ["69", "69"],
    ["Rhône", "69"],
    ["rhone", "69"],
    ["2a", "2A"],
    ["2B", "2B"],
    ["1", "01"],
    ["971", "971"],
    ["Côte d'Or", "21"],
    ["Rhône (département 69)", "69"],
  ])("%j : le département %s", (s, code) => {
    expect(resoudreLieu(s)).toMatchObject({ genre: "departement", code });
  });

  it("un nom de commune ET de département : on demande lequel", () => {
    expect(codes("Vienne")).toEqual(expect.arrayContaining(["38544", "d86"]));
    expect(codes("Mayenne")).toEqual(expect.arrayContaining(["53147", "d53"]));
  });

  it("chaque choix proposé se résout ensuite sans nouvelle question", () => {
    for (const saisie of ["Vienne", "38200", "Villeneuve", "Saint-Sauveur", "Mayenne"]) {
      const l = resoudreLieu(saisie);
      expect(l.genre).toBe("plusieurs");
      if (l.genre !== "plusieurs") continue;
      for (const c of l.choix) expect(resoudreLieu(valeurDuLieu(c))).toEqual(c);
    }
  });

  it.each(["zzzzzz", "00000", "99", "123456", "<script>", "x".repeat(81), "Lyon (12)"])(
    "%j : inconnu",
    (s) => {
      expect(resoudreLieu(s)).toEqual({ genre: "inconnu" });
    },
  );

  it.each(["", "   "])("%j : vide", (s) => {
    expect(resoudreLieu(s)).toEqual({ genre: "vide" });
  });
});

describe("communeDeLAdresse", () => {
  it.each([
    ["1 rue Test, 69500 Bron", "69029"],
    ["1 rue Test 69003 LYON", "69123"],
    ["3 place X, 75011 Paris, France", "75056"],
    ["Zone Y - 69100 Villeurbanne", "69266"],
    ["1 rue Test, 38000 Grenoble BP 20123", "38185"],
  ])("%j → %s", (adresse, code) => {
    expect(communeDeLAdresse(adresse)).toMatchObject({ genre: "ville", code });
  });

  it.each([
    null,
    "",
    "1 rue Test, Bron",
    "1 rue Test, 38200 Lieu-dit",
    "69500 Bron et 38200 Vienne",
    "1 rue Test, 69999 Ailleurs",
  ])("%j : pas sans ambiguïté", (adresse) => {
    expect(communeDeLAdresse(adresse)).toBeNull();
  });
});
