import { describe, expect, it } from "vitest";
import { agregerParType, comparerAmeliorations, lireAgregatBrut } from "../ameliorations";
import { lireAmeliorations } from "../../ecran/ameliorations";

const r = (type: string, elements: number, erreurs: number, avertissements = 0) => ({
  type,
  elements,
  erreurs,
  avertissements,
});

describe("améliorations par type (lot 27)", () => {
  it("agrège pages, éléments valides, avertissements, erreurs par type", () => {
    const a = agregerParType([
      { chemin: "/fr/a", resumes: [r("FAQ", 2, 0, 1), r("Breadcrumbs", 1, 1)] },
      { chemin: "/fr/b", resumes: [r("FAQ", 3, 1)] },
    ]);
    expect(a.find((x) => x.type === "FAQ")).toEqual({
      type: "FAQ",
      pages: 2,
      elementsValides: 4,
      avertissements: 1,
      erreurs: 1,
    });
  });

  it("ignore les chemins non publics (/en, /api)", () => {
    expect(agregerParType([{ chemin: "/en/x", resumes: [r("FAQ", 1, 1)] }])).toEqual([]);
  });

  it("alerte seulement au-dessus de 10 % d'éléments en erreur", () => {
    const l = comparerAmeliorations(
      [
        { type: "A", pages: 10, elementsValides: 90, avertissements: 0, erreurs: 10 },
        { type: "B", pages: 10, elementsValides: 89, avertissements: 0, erreurs: 11 },
      ],
      null,
    );
    expect(l[0]!.alerte).toBe(false);
    expect(l[1]!.alerte).toBe(true);
    expect(l[1]!.variationErreurs).toBeNull();
  });

  it("compare avec la semaine précédente", () => {
    const l = comparerAmeliorations(
      [{ type: "A", pages: 12, elementsValides: 10, avertissements: 0, erreurs: 5 }],
      [{ type: "A", pages: 10, elementsValides: 10, avertissements: 0, erreurs: 2 }],
    );
    expect(l[0]!.variationErreurs).toBe(3);
    expect(l[0]!.variationPages).toBe(2);
  });

  it("source absente ou illisible → « indisponible », jamais zéro", async () => {
    expect(await lireAmeliorations({ hgetall: async () => ({}) })).toBe("indisponible");
    expect(
      await lireAmeliorations({
        hgetall: async () => {
          throw new Error("x");
        },
      }),
    ).toBe("indisponible");
    expect(lireAgregatBrut("pas du json")).toBeNull();
  });

  it("lit l'agrégat depuis Redis", async () => {
    const res = await lireAmeliorations({
      hgetall: async () => ({ "/fr/a": JSON.stringify([r("FAQ", 2, 1)]) }),
    });
    expect(res).not.toBe("indisponible");
    if (res !== "indisponible") expect(res.lignes[0]!.alerte).toBe(true);
  });
});
