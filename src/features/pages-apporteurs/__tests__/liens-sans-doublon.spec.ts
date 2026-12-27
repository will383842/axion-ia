import { describe, expect, it } from "vitest";
import { liensSansDoublon } from "../gabarits/Page";
import type { PageApporteur } from "../types";

const page = (bloc: unknown, liens: unknown): PageApporteur =>
  ({ sections: [{ bloc }], liens }) as unknown as PageApporteur;

const LIENS = [
  { type: "page", slug: "a" },
  { type: "page", slug: "b" },
  { type: "cas", id: "OR-01" },
  { type: "site", href: "/fr/faq", libelle: "Questions" },
];

describe("liens du bas de page", () => {
  it("ne répète pas une page déjà rangée dans le sommaire", () => {
    const sommaire = { type: "sommaire", themes: [{ titre: "t", slugs: ["a"] }] };
    expect(liensSansDoublon(page(sommaire, LIENS))).toEqual(LIENS.slice(1));
  });

  it("ne répète pas un cas concret déjà montré en dossier", () => {
    const cas = { type: "cas-concrets", intro: "i" };
    expect(liensSansDoublon(page(cas, LIENS))).toEqual([LIENS[0], LIENS[1], LIENS[3]]);
  });

  it("garde tous les liens quand rien n'est montré plus haut", () => {
    expect(liensSansDoublon(page({ type: "coches" }, LIENS))).toEqual(LIENS);
  });
});
