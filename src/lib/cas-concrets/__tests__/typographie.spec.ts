import { describe, expect, it } from "vitest";

import { avecEspacesInsecables, espacesInsecables } from "@/lib/cas-concrets/typographie";

describe("espaces insécables des contenus enrichis", () => {
  it.each([
    ["Qui relance ? Vous !", "Qui relance\u00a0? Vous\u00a0!"],
    ["Avant : après ; fin", "Avant\u00a0: après\u00a0; fin"],
    ["Le mot « devis » reste", "Le mot «\u00a0devis\u00a0» reste"],
    ["20 % de 300 €", "20\u00a0% de 300\u00a0€"],
    ["https://exemple.fr/a?b=1", "https://exemple.fr/a?b=1"],
  ])("%s", (avant, apres) => {
    expect(espacesInsecables(avant)).toBe(apres);
    expect(espacesInsecables(apres)).toBe(apres);
  });

  it("parcourt listes et objets, laisse la citation de la source mot pour mot", () => {
    expect(
      avecEspacesInsecables({ a: ["Oui ?"], n: null, chiffre: { phrase: "5 %", extrait: "5 %" } }),
    ).toEqual({ a: ["Oui\u00a0?"], n: null, chiffre: { phrase: "5\u00a0%", extrait: "5 %" } });
  });
});
