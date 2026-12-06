// Le champ « date limite » du formulaire dit la vérité : elle est OBLIGATOIRE pour publier.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const SOURCE = readFileSync(
  `${__dirname}/../../../components/admin/apporteurs/challenges/FormulaireChallenge.tsx`,
  "utf8",
);

describe("FormulaireChallenge : aide du champ date limite", () => {
  it("dit « Obligatoire pour publier » et à quoi sert la date", () => {
    expect(SOURCE).toContain(
      "Obligatoire pour publier. Fixe jusqu'à quand le paiement du client compte pour la prime.",
    );
  });
  it("ne dit plus « Facultatif » pour ce champ", () => {
    expect(SOURCE).not.toContain("Facultatif. Écrit dans le règlement seulement.");
  });
});
